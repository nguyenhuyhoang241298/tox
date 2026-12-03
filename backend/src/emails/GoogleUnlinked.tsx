import { Link, Text } from "./components";
import { greetingName } from "./greeting";
import { colors, Layout, textStyle } from "./Layout";

interface GoogleUnlinkedProps {
	name: string;
	securityUrl: string;
}

export function GoogleUnlinked({ name, securityUrl }: GoogleUnlinkedProps) {
	return (
		<Layout preview="Tài khoản Google vừa được hủy liên kết khỏi TOX">
			<Text style={textStyle}>Chào {greetingName(name)},</Text>
			<Text style={textStyle}>Một tài khoản Google vừa được hủy liên kết khỏi tài khoản TOX của bạn.</Text>
			<Text style={textStyle}>Nếu là bạn, không cần làm gì thêm.</Text>
			<Text style={{ ...textStyle, margin: 0 }}>
				Nếu không phải bạn, hãy đổi mật khẩu và kiểm tra tại{" "}
				<Link href={securityUrl} style={{ color: colors.primary }}>
					{securityUrl}
				</Link>
				.
			</Text>
		</Layout>
	);
}
