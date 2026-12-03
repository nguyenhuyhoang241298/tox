import { Link, Text } from "./components";
import { greetingName } from "./greeting";
import { colors, Layout, textStyle } from "./Layout";

interface GoogleLinkedProps {
	name: string;
	securityUrl: string;
}

export function GoogleLinked({ name, securityUrl }: GoogleLinkedProps) {
	return (
		<Layout preview="Tài khoản Google vừa được liên kết với TOX">
			<Text style={textStyle}>Chào {greetingName(name)},</Text>
			<Text style={textStyle}>Một tài khoản Google vừa được liên kết với tài khoản TOX của bạn.</Text>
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
