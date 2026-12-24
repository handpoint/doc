// Loads the search index the first time it is needed. The index is large, so a dynamic import keeps it
// out of the JavaScript that every page loads. Returns { referenceIndex, searchAliases }.
let loading = null;

export default function loadReferenceIndex() {
  if (!loading) {
    loading = import('@site/src/data/referenceIndex').then((m) => ({
      referenceIndex: m.referenceIndex,
      searchAliases: m.searchAliases || [],
    })).catch((error) => {
      loading = null; // Try again the next time, for example after a failed chunk download.
      throw error;
    });
  }
  return loading;
}
