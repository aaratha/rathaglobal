// "Country time series Pro (2000-2026)" shows as the name with its
// bracketed detail on a small line beneath, so names stay short. A
// trailing "Pro" or "Enterprise" is split off too, to show in the accent
// colour. Shared by Publications and Your products.
export function splitName(name: string): { main: string; tierWord: string; detail: string } {
  const match = /^(.*?)\s*\((.+)\)$/.exec(name)
  const head = match ? match[1]! : name
  const rawDetail = match ? match[2]! : ''
  const tierMatch = /^(.*)\s(Pro|Enterprise)$/.exec(head)
  return {
    main: tierMatch ? tierMatch[1]! : head,
    tierWord: tierMatch ? tierMatch[2]! : '',
    detail: rawDetail.charAt(0).toUpperCase() + rawDetail.slice(1),
  }
}
