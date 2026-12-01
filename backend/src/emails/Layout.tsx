import { Body, Container, Head, Html, Preview, Section, Text } from "@react-email/components";
import type { ReactNode } from "react";

// Giá trị lấy từ token chế độ sáng trong docs/design/DESIGN.md; thư không dùng được CSS variable của web.
export const colors = {
	background: "#FAFAF7",
	card: "#FFFFFF",
	foreground: "#0F172A",
	mutedForeground: "#475569",
	border: "#E2E8F0",
	primary: "#2563EB",
	primaryForeground: "#FFFFFF",
} as const;

export const fontFamily = '"Be Vietnam Pro", Arial, sans-serif';

export const textStyle = { color: colors.foreground, fontSize: "16px", lineHeight: "24px", margin: "0 0 16px" };

interface LayoutProps {
	preview: string;
	children: ReactNode;
}

export function Layout({ preview, children }: LayoutProps) {
	return (
		<Html lang="vi">
			<Head />
			<Preview>{preview}</Preview>
			<Body style={{ backgroundColor: colors.background, fontFamily, margin: 0, padding: "24px 0" }}>
				<Container style={{ maxWidth: "560px", margin: "0 auto", padding: "0 16px" }}>
					<Text style={{ color: colors.primary, fontSize: "24px", fontWeight: 700, margin: "0 0 16px" }}>TOX</Text>
					<Section
						style={{
							backgroundColor: colors.card,
							border: `1px solid ${colors.border}`,
							borderRadius: "12px",
							padding: "24px",
						}}
					>
						{children}
					</Section>
					<Text style={{ color: colors.mutedForeground, fontSize: "14px", lineHeight: "20px", margin: "16px 0 0" }}>
						Email tự động, vui lòng không trả lời.
					</Text>
				</Container>
			</Body>
		</Html>
	);
}
