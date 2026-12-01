import { Link, Text } from "./components";
import { greetingName } from "./greeting";
import { colors, Layout, textStyle } from "./Layout";

interface PasswordChangedProps {
	name: string;
	forgotPasswordUrl: string;
}

export function PasswordChanged({ name, forgotPasswordUrl }: PasswordChangedProps) {
	return (
		<Layout preview="Mật khẩu TOX của bạn vừa được thay đổi">
			<Text style={textStyle}>Chào {greetingName(name)},</Text>
			<Text style={textStyle}>Mật khẩu tài khoản TOX của bạn vừa được thay đổi. Mọi thiết bị đã được đăng xuất.</Text>
			<Text style={textStyle}>Nếu là bạn, không cần làm gì thêm.</Text>
			<Text style={{ ...textStyle, margin: 0 }}>
				Nếu không phải bạn, hãy đặt lại mật khẩu ngay tại{" "}
				<Link href={forgotPasswordUrl} style={{ color: colors.primary }}>
					{forgotPasswordUrl}
				</Link>
				.
			</Text>
		</Layout>
	);
}
