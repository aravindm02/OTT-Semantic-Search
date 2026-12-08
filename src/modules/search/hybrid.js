/**
 * Reciprocal Rank Fusion: score(d) = Σ 1 / (k + rank_i(d)).
 * Uses ranks, not raw scores, so BM25 scores (unbounded) and cosine scores (0..1) need no
 * normalisation. Done in Node so it works on any ES 8 version and licence.
 *
 * @param {Record<string, {id: string}[]>} rankedLists e.g. { keyword: [...], semantic: [...] }
 * @param {number} k
 */
export const reciprocalRankFusion = (rankedLists, k = 60) => {
	const fused = new Map();
	for (const [source, list] of Object.entries(rankedLists)) {
		list.forEach((item, index) => {
			const entry = fused.get(item.id) || { id: item.id, score: 0, ranks: {} };
			entry.score += 1 / (k + index + 1);
			entry.ranks[source] = index + 1;
			fused.set(item.id, entry);
		});
	}
	return [...fused.values()].sort((a, b) => b.score - a.score);
};
