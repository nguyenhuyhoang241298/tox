import { Link, Text } from "./components";
import { greetingName } from "./greeting";
import { colors, Layout, textStyle } from "./Layout";

interface PasskeyAddedProps {
	name: string;
	passkeyName: string;
	securityUrl: string;
}

export function PasskeyAdded({ name, passkeyName, securityUrl }: PasskeyAddedProps) {
	return (
		<Layout preview="Tài khoản TOX vừa được thêm passkey">
			<Text style={textStyle}>Chào {greetingName(name)},</Text>
			<Text style={textStyle}>Một passkey "{passkeyName}" vừa được thêm vào tài khoản TOX của bạn.</Text>
			<Text style={textStyle}>Nếu là bạn, không cần làm gì thêm.</Text>
			<Text style={{ ...textStyle, margin: 0 }}>
				Nếu không phải bạn, hãy đổi mật khẩu và xóa passkey này tại trang Bảo mật:{" "}
				<Link href={securityUrl} style={{ color: colors.primary }}>
					{securityUrl}
				</Link>
				.
			</Text>
		</Layout>
	);
}
