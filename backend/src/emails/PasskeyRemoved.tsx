import { Link, Text } from "./components";
import { greetingName } from "./greeting";
import { colors, Layout, textStyle } from "./Layout";

interface PasskeyRemovedProps {
	name: string;
	passkeyName: string;
	securityUrl: string;
}

export function PasskeyRemoved({ name, passkeyName, securityUrl }: PasskeyRemovedProps) {
	return (
		<Layout preview="Một passkey đã bị xóa khỏi tài khoản TOX">
			<Text style={textStyle}>Chào {greetingName(name)},</Text>
			<Text style={textStyle}>Passkey "{passkeyName}" vừa bị xóa khỏi tài khoản TOX của bạn.</Text>
			<Text style={textStyle}>Nếu là bạn, không cần làm gì thêm.</Text>
			<Text style={{ ...textStyle, margin: 0 }}>
				Nếu không phải bạn, hãy đổi mật khẩu và kiểm tra các passkey còn lại tại trang Bảo mật:{" "}
				<Link href={securityUrl} style={{ color: colors.primary }}>
					{securityUrl}
				</Link>
				.
			</Text>
		</Layout>
	);
}
