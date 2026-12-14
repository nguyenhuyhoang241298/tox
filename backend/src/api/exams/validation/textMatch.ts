/** Chuẩn hóa để so câu trích: gộp khoảng trắng, dấu nháy cong → thẳng. Vẫn phân biệt chữ hoa/thường. */
export function normalizeQuote(text: string): string {
	return text
		.replace(/[‘’‛′]/g, "'")
		.replace(/[“”‟″]/g, '"')
		.replace(/\s+/g, " ")
		.trim();
}

export function containsQuote(haystack: string, quote: string): boolean {
	const needle = normalizeQuote(quote);
	return needle.length > 0 && normalizeQuote(haystack).includes(needle);
}
