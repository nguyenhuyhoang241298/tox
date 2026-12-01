import { render } from "@react-email/render";
import type { ReactElement } from "react";

// Bản text tắt ngắt dòng: link xác minh rất dài, bị ngắt thì không bấm/chép được
export async function renderMail(element: ReactElement): Promise<{ html: string; text: string }> {
	const [html, text] = await Promise.all([
		render(element),
		render(element, { plainText: true, htmlToTextOptions: { wordwrap: false } }),
	]);
	return { html, text };
}
