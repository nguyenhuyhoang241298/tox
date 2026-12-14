import { LISTENING_PARTS, P7_BLUEPRINT, PART_BLUEPRINT, PARTS, partOfSetType, SET_TYPES } from "@/api/exams/blueprint";

describe("blueprint", () => {
	it("đủ 200 câu, 100 câu nghe", () => {
		const total = PARTS.reduce((sum, part) => sum + PART_BLUEPRINT[part].questions, 0);
		const listening = LISTENING_PARTS.reduce((sum, part) => sum + PART_BLUEPRINT[part].questions, 0);
		expect(total).toBe(200);
		expect(listening).toBe(100);
	});

	it("Part 7 gồm bộ đơn và bộ đôi/ba khớp tổng", () => {
		expect(P7_BLUEPRINT.single.questions + P7_BLUEPRINT.multiple.questions).toBe(PART_BLUEPRINT[7].questions);
		expect(P7_BLUEPRINT.single.groups + P7_BLUEPRINT.multiple.groups).toBe(PART_BLUEPRINT[7].groups);
	});

	it("mỗi set type thuộc đúng một Part", () => {
		for (const setType of SET_TYPES) {
			const parts = PARTS.filter((part) => PART_BLUEPRINT[part].setTypes.includes(setType));
			expect(parts).toEqual([partOfSetType(setType)]);
		}
	});
});
