import { eq } from "drizzle-orm";
import request from "supertest";
import {
	markVerified,
	ORIGIN,
	sessionCookie,
	signIn,
	signUp,
	userId,
	WARM_UP_TIMEOUT_MS,
	warmUpServer,
} from "@/api/auth/__tests__/helpers";
import type { Role } from "@/api/auth/roles";
import { setUserRole } from "@/api/auth/userRole";
import type { GroupForValidation } from "@/api/exams/examContentModel";
import type { GroupBody } from "@/api/exams/examModel";
import { examRepository } from "@/api/exams/examRepository";
import { examService } from "@/api/exams/examService";
import { mailer } from "@/common/mailer";
import { examItem, examVersion, questionGroup } from "@/db/schema";
import { installCaptchaStub } from "@/test/captchaStub";
import { validExam } from "./fixtures";

vi.mock("@/db", () => import("@/test/testDb").then((m) => m.createTestDbModule()));

const BASE = "/api/v1/admin/exams";
const PASSWORD = "mat khau rat dai cho test";
const cookies = {} as Record<Role, string>;
let ipCounter = 10;

beforeAll(async () => {
	await warmUpServer();
	// beforeEach của setup chưa chạy trong beforeAll: tự cài stub CAPTCHA và chặn gửi thư cho bước tạo tài khoản.
	installCaptchaStub();
	vi.spyOn(mailer, "send").mockResolvedValue(undefined);
	const { db } = await import("@/db");
	for (const role of ["student", "editor", "reviewer", "admin"] as const) {
		const email = `${role}@exam.test`;
		const ip = `203.0.113.${ipCounter++}`;
		await signUp(ip, { name: role, email, password: PASSWORD });
		await markVerified(email);
		if (role !== "student") await setUserRole(db, email, role);
		const res = await signIn(ip, { email, password: PASSWORD });
		expect(res.status).toBe(200);
		cookies[role] = sessionCookie(res);
	}
}, WARM_UP_TIMEOUT_MS);

afterAll(async () => {
	const { closeDatabase } = await import("@/db");
	await closeDatabase();
});

type Method = "get" | "post" | "patch" | "put" | "delete";

/** Gọi API với vai trò `as` (null = chưa đăng nhập); mỗi lần một IP mới để không chạm giới hạn chung. */
async function api(method: Method, path: string, as: Role | null, body?: object) {
	const { app } = await import("@/server");
	let req = request(app)
		[method](`${BASE}${path}`)
		.set("Origin", ORIGIN)
		.set("X-Forwarded-For", `198.51.100.${(ipCounter++ % 250) + 1}`);
	if (as) req = req.set("Cookie", cookies[as]);
	return body ? req.send(body) : req;
}

async function createExam(title = "Đề luyện 1"): Promise<string> {
	const res = await api("post", "", "editor", { title, description: "  " });
	expect(res.status).toBe(201);
	return res.body.responseObject.id;
}

/** Nhóm trong fixture sang dạng body gửi lên. */
function bodyOf(group: GroupForValidation): GroupBody {
	return {
		part: group.part,
		setType: group.setType,
		content: group.content as Record<string, unknown>,
		questions: group.questions.map(({ id: _id, position: _p, ...q }) => q),
	} as GroupBody;
}

const fixtureGroups = () => validExam().groups;
const firstOfPart = (part: number) => {
	const g = fixtureGroups().find((group) => group.part === part);
	if (!g) throw new Error(`Không có nhóm Part ${part}`);
	return g;
};

describe("quyền truy cập", () => {
	it("401 khi chưa đăng nhập, 403 với học viên", async () => {
		expect((await api("get", "", null)).status).toBe(401);
		const res = await api("get", "", "student");
		expect(res.status).toBe(403);
		expect(res.body.message).toBe("Bạn không có quyền thực hiện thao tác này");
	});

	it("editor, reviewer, admin đều xem được danh sách", async () => {
		for (const role of ["editor", "reviewer", "admin"] as const) {
			expect((await api("get", "", role)).status).toBe(200);
		}
	});

	it("chỉ admin xóa được đề", async () => {
		const id = await createExam("Đề để xóa");
		expect((await api("delete", `/${id}`, "editor")).status).toBe(403);
		expect((await api("delete", `/${id}`, "reviewer")).status).toBe(403);
		expect((await api("delete", `/${id}`, "admin")).status).toBe(200);
		expect((await api("get", `/${id}`, "admin")).status).toBe(404);
	});
});

describe("tạo và sửa đề", () => {
	it("tạo đề nháp, mô tả rỗng thành null, có trong danh sách với 0 câu", async () => {
		const id = await createExam("Đề mới");
		const detail = await api("get", `/${id}`, "editor");
		expect(detail.body.responseObject).toMatchObject({
			title: "Đề mới",
			description: null,
			status: "draft",
			groups: [],
		});
		const list = await api("get", "", "editor");
		expect(list.body.responseObject).toContainEqual(expect.objectContaining({ id, questionCount: 0, status: "draft" }));
	});

	it("400 khi thiếu tiêu đề hoặc id không phải uuid", async () => {
		expect((await api("post", "", "editor", { title: "  " })).status).toBe(400);
		expect((await api("get", "/khong-phai-uuid", "editor")).status).toBe(400);
	});

	it("404 với đề không tồn tại", async () => {
		expect((await api("get", "/00000000-0000-4000-8000-000000000000", "editor")).status).toBe(404);
	});

	it("sửa tiêu đề", async () => {
		const id = await createExam();
		const res = await api("patch", `/${id}`, "editor", { title: "Tên mới" });
		expect(res.status).toBe(200);
		expect(res.body.responseObject.title).toBe("Tên mới");
	});
});

describe("nhóm câu", () => {
	it("thêm nhóm, đánh số câu theo Part, thay và bỏ nhóm", async () => {
		const id = await createExam();
		const p5 = firstOfPart(5);
		const p1 = firstOfPart(1);
		let res = await api("post", `/${id}/groups`, "editor", bodyOf(p5));
		expect(res.status).toBe(201);
		res = await api("post", `/${id}/groups`, "editor", bodyOf(p1));
		const groups = res.body.responseObject.groups;
		expect(groups.map((g: { part: number }) => g.part)).toEqual([1, 5]);
		expect(groups[0].questions[0].number).toBe(1);
		expect(groups[1].questions[0].number).toBe(2);

		const p5Id = groups[1].id;
		const changed = { ...bodyOf(p5), questions: [{ ...bodyOf(p5).questions[0], stem: "The report ------- on time." }] };
		res = await api("put", `/${id}/groups/${p5Id}`, "editor", changed);
		expect(res.status).toBe(200);
		expect(res.body.responseObject.groups[1].questions[0].stem).toBe("The report ------- on time.");

		res = await api("delete", `/${id}/groups/${p5Id}`, "editor");
		expect(res.status).toBe(200);
		expect(res.body.responseObject.groups).toHaveLength(1);
		const { db } = await import("@/db");
		expect(await db.select().from(questionGroup).where(eq(questionGroup.id, p5Id))).toHaveLength(0);
	});

	it("400 khi loại nhóm không thuộc Part hoặc content sai cấu trúc", async () => {
		const id = await createExam();
		const wrongPart = await api("post", `/${id}/groups`, "editor", { ...bodyOf(firstOfPart(5)), part: 6 });
		expect(wrongPart.status).toBe(400);
		expect(wrongPart.body.message).toContain("không thuộc Part 6");
		const badContent = await api("post", `/${id}/groups`, "editor", { ...bodyOf(firstOfPart(6)), content: {} });
		expect(badContent.status).toBe(400);
		expect(badContent.body.message).toContain("Nội dung nhóm không hợp lệ");
	});

	it("không đổi Part khi thay nhóm", async () => {
		const id = await createExam();
		const res = await api("post", `/${id}/groups`, "editor", bodyOf(firstOfPart(5)));
		const groupId = res.body.responseObject.groups[0].id;
		expect((await api("put", `/${id}/groups/${groupId}`, "editor", bodyOf(firstOfPart(1)))).status).toBe(400);
	});

	it("404 khi nhóm không thuộc đề", async () => {
		const a = await createExam("A");
		const b = await createExam("B");
		const res = await api("post", `/${a}/groups`, "editor", bodyOf(firstOfPart(5)));
		const groupId = res.body.responseObject.groups[0].id;
		expect((await api("delete", `/${b}/groups/${groupId}`, "editor")).status).toBe(404);
		expect((await api("put", `/${b}/groups/${groupId}`, "editor", bodyOf(firstOfPart(5)))).status).toBe(404);
		expect((await api("post", `/${b}/groups/${groupId}/move`, "editor", { direction: "up" })).status).toBe(404);
	});

	it("đổi chỗ nhóm trong cùng Part; ở mép thì giữ nguyên", async () => {
		const id = await createExam();
		const p5 = fixtureGroups().filter((g) => g.part === 5);
		await api("post", `/${id}/groups`, "editor", bodyOf(p5[0] as GroupForValidation));
		const res = await api("post", `/${id}/groups`, "editor", bodyOf(p5[1] as GroupForValidation));
		const [first, second] = res.body.responseObject.groups;
		const moved = await api("post", `/${id}/groups/${second.id}/move`, "editor", { direction: "up" });
		expect(moved.status).toBe(200);
		expect(moved.body.responseObject.groups.map((g: { id: string }) => g.id)).toEqual([second.id, first.id]);
		const edge = await api("post", `/${id}/groups/${second.id}/move`, "editor", { direction: "up" });
		expect(edge.status).toBe(200);
		expect(edge.body.responseObject.groups.map((g: { id: string }) => g.id)).toEqual([second.id, first.id]);
	});

	it("đổi chỗ xuống dưới, và không vượt sang Part khác", async () => {
		const id = await createExam();
		const p5 = fixtureGroups().filter((g) => g.part === 5);
		await api("post", `/${id}/groups`, "editor", bodyOf(p5[0] as GroupForValidation));
		await api("post", `/${id}/groups`, "editor", bodyOf(p5[1] as GroupForValidation));
		const res = await api("post", `/${id}/groups`, "editor", bodyOf(firstOfPart(6)));
		const [a, b, p6] = res.body.responseObject.groups;
		const down = await api("post", `/${id}/groups/${a.id}/move`, "editor", { direction: "down" });
		expect(down.body.responseObject.groups.map((g: { id: string }) => g.id)).toEqual([b.id, a.id, p6.id]);
		const edge = await api("post", `/${id}/groups/${a.id}/move`, "editor", { direction: "down" });
		expect(edge.status).toBe(200);
		expect(edge.body.responseObject.groups.map((g: { id: string }) => g.id)).toEqual([b.id, a.id, p6.id]);
	});

	it("nhiều lần thêm nhóm cùng lúc vẫn cho vị trí khác nhau", async () => {
		const id = await createExam();
		const p5 = fixtureGroups()
			.filter((g) => g.part === 5)
			.slice(0, 5);
		const results = await Promise.all(p5.map((g) => api("post", `/${id}/groups`, "editor", bodyOf(g))));
		expect(results.map((r) => r.status)).toEqual([201, 201, 201, 201, 201]);
		const { db } = await import("@/db");
		const positions = (await db.select().from(examItem).where(eq(examItem.examId, id))).map((r) => r.position);
		expect(new Set(positions).size).toBe(5);
	});

	it("xóa đề xóa luôn nhóm và câu hỏi của đề", async () => {
		const id = await createExam();
		const res = await api("post", `/${id}/groups`, "editor", bodyOf(firstOfPart(5)));
		const groupId = res.body.responseObject.groups[0].id;
		expect((await api("delete", `/${id}`, "admin")).status).toBe(200);
		const { db } = await import("@/db");
		expect(await db.select().from(questionGroup).where(eq(questionGroup.id, groupId))).toHaveLength(0);
		expect(await db.select().from(examItem).where(eq(examItem.examId, id))).toHaveLength(0);
	});
});

describe("kiểm tra và trạng thái", () => {
	it("báo cáo kiểm tra của đề rỗng có lỗi số câu", async () => {
		const id = await createExam();
		const res = await api("get", `/${id}/validation`, "editor");
		expect(res.status).toBe(200);
		expect(res.body.responseObject.errorCount).toBeGreaterThan(0);
		expect(res.body.responseObject.issues).toContainEqual(expect.objectContaining({ code: "part_question_count" }));
	});

	it("chặn xuất bản khi còn lỗi (422 kèm báo cáo), và khóa sửa khi không còn nháp", async () => {
		const id = await createExam();
		const added = await api("post", `/${id}/groups`, "editor", bodyOf(firstOfPart(5)));
		const groupId = added.body.responseObject.groups[0].id;
		expect((await api("post", `/${id}/status`, "editor", { status: "review" })).status).toBe(200);
		expect((await api("patch", `/${id}`, "editor", { title: "x" })).status).toBe(409);
		expect((await api("post", `/${id}/groups`, "editor", bodyOf(firstOfPart(5)))).status).toBe(409);
		expect((await api("post", `/${id}/status`, "editor", { status: "published" })).status).toBe(403);
		const blocked = await api("post", `/${id}/status`, "reviewer", { status: "published" });
		expect(blocked.status).toBe(422);
		expect(blocked.body.responseObject.errorCount).toBeGreaterThan(0);
		expect((await api("get", `/${id}`, "reviewer")).body.responseObject.status).toBe("review");
		expect((await api("put", `/${id}/groups/${groupId}`, "editor", bodyOf(firstOfPart(5)))).status).toBe(409);
		expect((await api("delete", `/${id}/groups/${groupId}`, "editor")).status).toBe(409);
		expect((await api("post", `/${id}/groups/${groupId}/move`, "editor", { direction: "up" })).status).toBe(409);
		expect((await api("post", `/${id}/status`, "reviewer", { status: "draft" })).status).toBe(200);
	});

	it("kịch bản audio: 404 với đề không có, học viên bị chặn, đề đủ phần nghe có thời lượng 44–46 phút", async () => {
		expect((await api("get", `/${crypto.randomUUID()}/audio-script`, "editor")).status).toBe(404);
		const id = await createExam();
		expect((await api("get", `/${id}/audio-script`, "student")).status).toBe(403);
		const empty = await api("get", `/${id}/audio-script`, "reviewer");
		expect(empty.status).toBe(200);
		expect(empty.body.responseObject).toMatchObject({ segments: [], totalMs: 0, listeningQuestions: 0 });
		const editorId = await userId("editor@exam.test");
		await examRepository.transaction(async (tx) => {
			for (const group of fixtureGroups().filter((g) => g.part <= 4))
				await examRepository.addGroup(tx, id, bodyOf(group), editorId);
		});
		const res = await api("get", `/${id}/audio-script`, "editor");
		expect(res.body.responseObject.listeningQuestions).toBe(100);
		expect(res.body.responseObject.totalMs).toBeGreaterThanOrEqual(44 * 60_000);
		expect(res.body.responseObject.totalMs).toBeLessThanOrEqual(46 * 60_000);
		expect(res.body.responseObject.segments[0]).toMatchObject({
			kind: "speech",
			part: 1,
			role: "narrator",
			voice: "N",
		});
	});

	it("409 với chuyển trạng thái không hợp lệ", async () => {
		const id = await createExam();
		expect((await api("post", `/${id}/status`, "admin", { status: "published" })).status).toBe(409);
		expect((await api("post", `/${id}/status`, "admin", { status: "draft" })).status).toBe(409);
	});

	it("đề đủ 200 câu xuất bản được; chỉ admin trả đề đã xuất bản về nháp", async () => {
		const id = await createExam("Đề đầy đủ");
		const editorId = await userId("editor@exam.test");
		// Thêm thẳng qua repository cho nhanh; đường HTTP của từng nhóm đã thử ở trên.
		await examRepository.transaction(async (tx) => {
			for (const group of fixtureGroups()) await examRepository.addGroup(tx, id, bodyOf(group), editorId);
		});
		const report = await api("get", `/${id}/validation`, "reviewer");
		expect(report.body.responseObject).toMatchObject({ errorCount: 0, warningCount: 0 });
		const list = await api("get", "", "editor");
		expect(list.body.responseObject).toContainEqual(expect.objectContaining({ id, questionCount: 200 }));

		await api("post", `/${id}/status`, "editor", { status: "review" });
		const published = await api("post", `/${id}/status`, "reviewer", { status: "published" });
		expect(published.status).toBe(200);
		expect(published.body.responseObject.status).toBe("published");
		expect(published.body.responseObject.publishedAt).not.toBeNull();

		expect((await api("post", `/${id}/status`, "reviewer", { status: "draft" })).status).toBe(403);
		expect((await api("post", `/${id}/status`, "admin", { status: "draft" })).status).toBe(200);
	});
});

describe("bản chụp đề khi xuất bản (ROOM-02)", () => {
	/** Tạo đề đủ 200 câu, đưa qua duyệt và xuất bản. */
	async function publishFullExam(title: string): Promise<string> {
		const id = await createExam(title);
		const editorId = await userId("editor@exam.test");
		await examRepository.transaction(async (tx) => {
			for (const group of fixtureGroups()) await examRepository.addGroup(tx, id, bodyOf(group), editorId);
		});
		expect((await api("post", `/${id}/status`, "editor", { status: "review" })).status).toBe(200);
		expect((await api("post", `/${id}/status`, "reviewer", { status: "published" })).status).toBe(200);
		return id;
	}

	async function versionsOf(examId: string) {
		const { db } = await import("@/db");
		return db.select().from(examVersion).where(eq(examVersion.examId, examId)).orderBy(examVersion.version);
	}

	it("xuất bản ghi bản 1; xuất bản lại sau khi sửa ghi bản 2, bản 1 giữ nguyên", async () => {
		const id = await publishFullExam("Đề chụp");
		const [first] = await versionsOf(id);
		expect(first).toMatchObject({ version: 1, title: "Đề chụp", questionCount: 200 });

		expect((await api("post", `/${id}/status`, "admin", { status: "draft" })).status).toBe(200);
		expect((await versionsOf(id)).length).toBe(1);
		expect((await api("patch", `/${id}`, "editor", { title: "Đề chụp (sửa)" })).status).toBe(200);
		await api("post", `/${id}/status`, "editor", { status: "review" });
		expect((await api("post", `/${id}/status`, "reviewer", { status: "published" })).status).toBe(200);

		const versions = await versionsOf(id);
		expect(versions.map((v) => [v.version, v.title])).toEqual([
			[1, "Đề chụp"],
			[2, "Đề chụp (sửa)"],
		]);
		expect(versions[0]?.snapshot).toEqual(first?.snapshot);
		expect((await examService.publishedVersion(id))?.version).toBe(2);
	});

	it("xuất bản bị chặn thì không ghi bản chụp; đề chưa xuất bản không có bản cho phòng thi", async () => {
		const id = await createExam("Đề thiếu");
		await api("post", `/${id}/status`, "editor", { status: "review" });
		expect((await api("post", `/${id}/status`, "reviewer", { status: "published" })).status).toBe(422);
		expect(await versionsOf(id)).toEqual([]);
		expect(await examService.publishedVersion(id)).toBeUndefined();
	});

	it("xóa đề vẫn giữ bản chụp, chỉ bỏ liên kết", async () => {
		const id = await publishFullExam("Đề sẽ xóa");
		const [version] = await versionsOf(id);
		expect((await api("delete", `/${id}`, "admin")).status).toBe(200);
		const kept = await examRepository.findVersion(version?.id ?? "");
		expect(kept).toMatchObject({ examId: null, title: "Đề sẽ xóa", version: 1 });
	});

	it("đề xuất bản trước khi có bản chụp: tạo bản 1 đúng một lần dù gọi cùng lúc", async () => {
		const id = await publishFullExam("Đề cũ");
		const { db } = await import("@/db");
		await db.delete(examVersion).where(eq(examVersion.examId, id));
		const results = await Promise.all([examService.publishedVersion(id), examService.publishedVersion(id)]);
		expect(results.map((r) => r?.version)).toEqual([1, 1]);
		expect(results[0]?.id).toBe(results[1]?.id);
		expect((await versionsOf(id)).length).toBe(1);
		expect(results[0]?.snapshot.groups.length).toBeGreaterThan(0);
	});
});
