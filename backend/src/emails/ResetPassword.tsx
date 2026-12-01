import { Button, Link, Text } from "./components";
import { greetingName } from "./greeting";
import { colors, Layout, textStyle } from "./Layout";

interface ResetPasswordProps {
	name: string;
	url: string;
}

export function ResetPassword({ name, url }: ResetPasswordProps) {
	return (
		<Layout preview="Đặt mật khẩu mới cho tài khoản TOX của bạn">
			<Text style={textStyle}>Chào {greetingName(name)},</Text>
			<Text style={textStyle}>
				Bấm vào nút dưới đây để đặt mật khẩu mới cho tài khoản TOX của bạn (hiệu lực trong 30 phút):
			</Text>
			<Button
				href={url}
				style={{
					backgroundColor: colors.primary,
					color: colors.primaryForeground,
					borderRadius: "8px",
					fontSize: "16px",
					fontWeight: 600,
					padding: "12px 20px",
				}}
			>
				Đặt mật khẩu mới
			</Button>
			<Text style={{ ...textStyle, margin: "24px 0 8px" }}>Nếu nút không bấm được, mở liên kết này:</Text>
			<Text style={{ ...textStyle, wordBreak: "break-all" }}>
				<Link href={url} style={{ color: colors.primary }}>
					{url}
				</Link>
			</Text>
			<Text style={{ ...textStyle, color: colors.mutedForeground, margin: 0 }}>
				Nếu bạn không yêu cầu, hãy bỏ qua email này, mật khẩu của bạn không thay đổi.
			</Text>
		</Layout>
	);
}
