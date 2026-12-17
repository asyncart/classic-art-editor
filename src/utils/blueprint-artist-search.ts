import profiles from '@/data/artist-profiles.json';
import { artistCreditParts, findArtistLink } from '@/utils/artist-links';

const linkedNames = new Map<string, Set<string>>();
for (const profile of profiles.profiles) {
  for (const { recordId } of profile.works) {
    const names = linkedNames.get(recordId) ?? new Set<string>();
    for (const name of [profile.name, profile.username, ...profile.aliases]) {
      if (name) names.add(name);
    }
    linkedNames.set(recordId, names);
  }
}

const creditNames = new Map<string, string[]>();
export function blueprintArtistNames(credit: string, recordId?: string) {
  let names = creditNames.get(credit);
  if (!names) {
    names = Array.from(
      new Set(
        artistCreditParts(credit).flatMap(({ text, href }) =>
          href ? (findArtistLink(text)?.names ?? []) : [],
        ),
      ),
    );
    creditNames.set(credit, names);
  }
  return [
    credit,
    ...names,
    ...(recordId ? Array.from(linkedNames.get(recordId) ?? []) : []),
  ];
}
