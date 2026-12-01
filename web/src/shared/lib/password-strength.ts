export type PasswordScore = 0 | 1 | 2 | 3 | 4

const LABELS: Record<PasswordScore, string> = {
  0: 'Yếu',
  1: 'Yếu',
  2: 'Trung bình',
  3: 'Khá mạnh',
  4: 'Mạnh',
}

let ready:
  Promise<{ check: (password: string) => { score: number } }> | undefined

function load() {
  ready ??= Promise.all([
    import('@zxcvbn-ts/core'),
    import('@zxcvbn-ts/language-common'),
  ]).then(([core, common]) => {
    return new core.ZxcvbnFactory({
      dictionary: common.dictionary,
      graphs: common.adjacencyGraphs,
    })
  })
  return ready
}

/** Advisory only; zxcvbn is loaded on demand so it stays out of the main bundle. */
export async function estimatePasswordStrength(
  password: string,
): Promise<{ score: PasswordScore; label: string }> {
  const zxcvbn = await load()
  const score = zxcvbn.check(password).score as PasswordScore
  return { score, label: LABELS[score] }
}
