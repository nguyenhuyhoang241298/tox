import type { CSSProperties, ReactNode } from "react";

// Bộ khung thư tối giản thay cho @react-email/components (gói đã ngừng hỗ trợ và nạp cả Tailwind, Prism,
// làm server khởi động chậm). Dựng theo cách thư HTML vẫn dùng: bảng lồng nhau, style inline.

interface BoxProps {
	style?: CSSProperties;
	children?: ReactNode;
}

export function Html({ lang, children }: { lang: string; children: ReactNode }) {
	return (
		<html lang={lang} dir="ltr">
			{children}
		</html>
	);
}

export function Head() {
	return (
		<head>
			<meta content="text/html; charset=UTF-8" httpEquiv="Content-Type" />
			<meta name="x-apple-disable-message-reformatting" />
		</head>
	);
}

// Dòng xem trước trong hộp thư; ẩn trong thân thư và bị bỏ khỏi bản text (data-skip-in-text của @react-email/render)
export function Preview({ children }: { children: string }) {
	return (
		<div
			style={{ display: "none", overflow: "hidden", lineHeight: "1px", opacity: 0, maxHeight: 0, maxWidth: 0 }}
			data-skip-in-text="true"
		>
			{children}
		</div>
	);
}

function OneCellTable({ style, children, width }: BoxProps & { width?: string }) {
	return (
		<table
			align="center"
			width={width ?? "100%"}
			border={0}
			cellPadding="0"
			cellSpacing="0"
			role="presentation"
			style={style}
		>
			<tbody>
				<tr>
					<td>{children}</td>
				</tr>
			</tbody>
		</table>
	);
}

export function Body({ style, children }: BoxProps) {
	return (
		<body style={{ margin: 0, padding: 0, backgroundColor: style?.backgroundColor }}>
			<OneCellTable style={style}>{children}</OneCellTable>
		</body>
	);
}

export function Container({ style, children }: BoxProps) {
	return <OneCellTable style={style}>{children}</OneCellTable>;
}

export function Section({ style, children }: BoxProps) {
	return <OneCellTable style={style}>{children}</OneCellTable>;
}

export function Text({ style, children }: BoxProps) {
	return <p style={style}>{children}</p>;
}

export function Link({ href, style, children }: BoxProps & { href: string }) {
	return (
		<a href={href} style={{ textDecoration: "none", ...style }} target="_blank" rel="noopener">
			{children}
		</a>
	);
}

// Nút dạng bảng: Outlook bản desktop bỏ padding của <a>, nhưng vẫn tô nền ô bảng
export function Button({ href, style, children }: BoxProps & { href: string }) {
	const { backgroundColor, borderRadius, ...linkStyle } = style ?? {};
	return (
		<table border={0} cellPadding="0" cellSpacing="0" role="presentation">
			<tbody>
				<tr>
					<td style={{ backgroundColor, borderRadius }}>
						<a
							href={href}
							style={{ display: "inline-block", textDecoration: "none", borderRadius, ...linkStyle }}
							target="_blank"
							rel="noopener"
						>
							{children}
						</a>
					</td>
				</tr>
			</tbody>
		</table>
	);
}
