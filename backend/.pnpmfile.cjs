// better-call khai báo zod là peer tùy chọn. Nếu để pnpm tự giải peer thì nó lấy zod 3 của backend
// (do @better-auth/passkey kéo better-call lên cấp gốc), làm Better Auth chạy better-call với zod 3.
// Cố định zod 4.6.7 (đúng bản mà better-auth đã dùng trước khi thêm passkey) cho mọi bản better-call.
function readPackage(pkg) {
	if (pkg.name === "better-call") {
		delete pkg.peerDependencies?.zod;
		delete pkg.peerDependenciesMeta?.zod;
		pkg.dependencies = { ...pkg.dependencies, zod: "4.6.7" };
	}
	return pkg;
}

module.exports = { hooks: { readPackage } };
