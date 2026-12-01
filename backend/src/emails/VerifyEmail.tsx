import { Button, Link, Text } from "@react-email/components";
import { greetingName } from "./greeting";
import { colors, Layout, textStyle } from "./Layout";

interface VerifyEmailProps {
	name: string;
	url: string;
}

export function VerifyEmail({ name, url }: VerifyEmailProps) {
	return (
		<Layout preview="Kích hoạt tài khoản TOX của bạn">
			<Text style={textStyle}>Chào {greetingName(name)},</Text>
			<Text style={textStyle}>Bấm vào nút dưới đây để kích hoạt tài khoản TOX của bạn (hiệu lực trong 24 giờ):</Text>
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
				Kích hoạt tài khoản
			</Button>
			<Text style={{ ...textStyle, margin: "24px 0 8px" }}>Nếu nút không bấm được, mở liên kết này:</Text>
			<Text style={{ ...textStyle, wordBreak: "break-all" }}>
				<Link href={url} style={{ color: colors.primary }}>
					{url}
				</Link>
			</Text>
			<Text style={{ ...textStyle, color: colors.mutedForeground, margin: 0 }}>
				Nếu bạn không đăng ký TOX, hãy bỏ qua email này.
			</Text>
		</Layout>
	);
}
