// Lỗi gửi thư chỉ mang mã lỗi; không mang message của nhà cung cấp vì có thể chứa địa chỉ hay nội dung thư.
export class MailSendError extends Error {
	readonly code: string;

	constructor(code: string) {
		super(`Gửi thư thất bại: ${code}`);
		this.name = "MailSendError";
		this.code = code;
	}
}
