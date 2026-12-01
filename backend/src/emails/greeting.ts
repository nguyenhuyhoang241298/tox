// Tên do người đăng ký tự nhập, và ai cũng đăng ký được bằng email người khác. Gmail/Outlook tự biến URL,
// tên miền, địa chỉ email trần thành link bấm được, nên tên có ".", ":", "/" hoặc "@" thì chào chung.
export function greetingName(name: string): string {
	return /[.:/@]/.test(name) ? "bạn" : name;
}
