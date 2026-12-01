import { Text } from "@react-email/components";
import { greetingName } from "./greeting";
import { Layout, textStyle } from "./Layout";

interface SignupAttemptProps {
	name: string;
}

export function SignupAttempt({ name }: SignupAttemptProps) {
	return (
		<Layout preview="Có người vừa thử đăng ký TOX bằng email của bạn">
			<Text style={textStyle}>Chào {greetingName(name)},</Text>
			<Text style={textStyle}>Vừa có người thử đăng ký TOX bằng địa chỉ email này.</Text>
			<Text style={textStyle}>Nếu là bạn: tài khoản của bạn đã có sẵn, chức năng đăng nhập sẽ sớm có.</Text>
			<Text style={{ ...textStyle, margin: 0 }}>
				Nếu không phải bạn: bạn có thể bỏ qua email này, tài khoản của bạn không bị thay đổi.
			</Text>
		</Layout>
	);
}
