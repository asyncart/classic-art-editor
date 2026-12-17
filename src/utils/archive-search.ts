import { isArchiveVisible } from './archive-visibility';
import snapshot from '@/data/archive-index.json';
import { dreamRecorderRecords } from './dream-recorder';
import blueprintCollectionNames from '@/data/blueprint-collection-names.json';
import musicBlueprintCatalog from '@/data/music-blueprint-projects.json';
import musicBlueprintMetadata from '@/data/music-blueprint-metadata.json';
import { blueprintArtistNames } from '@/utils/blueprint-artist-search';
import { ipfsPath } from '@/utils/archive-media';

export interface ArchiveRecord {
  id: string;
  name: string;
  artist: string;
  description: string;
  family: string;
  kind: string;
  tokenId: string;
  contractAddress: string;
  coreAddress?: string;
  cid: string;
  link: string | null;
  source: string;
  identityStatus: string;
  metadataVerified: boolean;
  metadataLocal?: boolean;
  metadataUri?: string;
  slot?: string;
  image?: string;
  animationUrl?: string;
  imageSource?: string;
  collection?: string;
  blueprintId?: string;
}
export const displayStatuses = [
  { id: 'artwork', label: 'Artwork page available' },
  { id: 'preview', label: 'Artwork media indexed' },
  { id: 'metadata', label: 'Metadata indexed · preview on demand' },
] as const;
export function displayStatus(record: ArchiveRecord) {
  return record.link ? 'artwork' : record.image ? 'preview' : 'metadata';
}
export function displayStatusLabel(status: string) {
  return displayStatuses.find((s) => s.id === status)?.label ?? '';
}
export const normalizeArchiveSearch = (text: string) =>
  text
    .normalize('NFKD')
    .replace(new RegExp('\\p{M}', 'gu'), '')
    .toLowerCase()
    .replace(new RegExp('[^\\p{L}\\p{N}]+', 'gu'), ' ')
    .trim()
    .replace(/\s+/g, ' ');
// Keep the raw recovery inventory unchanged. Apply reviewed classifications at
// this shared boundary so search, facets, project pages and counts stay aligned.
const musicProjects = new Map(
  musicBlueprintCatalog.projects.map((p) => [p.id, p]),
);
const collectionNames: Readonly<Record<string, string>> =
  blueprintCollectionNames;
const recoveredMetadata: Record<
  string,
  Partial<ArchiveRecord>
> = musicBlueprintMetadata;
const allRecords: ArchiveRecord[] = (snapshot.records as ArchiveRecord[])
  .map((record) => {
    const collectionName = record.blueprintId
      ? collectionNames[record.blueprintId]
      : undefined;
    if (
      record.family === 'blueprints' &&
      collectionName &&
      !record.collection
    ) {
      record = { ...record, collection: collectionName };
    }
    const project =
      record.family === 'blueprints' && record.blueprintId
        ? musicProjects.get(record.blueprintId)
        : undefined;
    const isMusicContract =
      record.family === 'blueprints' &&
      [
        musicBlueprintCatalog.sharedContract,
        ...musicBlueprintCatalog.additionalContracts,
      ].some(
        (contract) => contract.address === record.contractAddress.toLowerCase(),
      );
    return project || isMusicContract
      ? {
          ...record,
          ...recoveredMetadata[record.cid],
          family: 'music-blueprints',
          collection: project?.name ?? record.collection,
        }
      : record;
  })
  .concat(dreamRecorderRecords);
const byCid = new Map(allRecords.filter((r) => r.cid).map((r) => [r.cid, r]));
const records = allRecords.filter(isArchiveVisible);
export function getArchiveRecords(
  includeHidden = false,
): readonly ArchiveRecord[] {
  return includeHidden ? allRecords : records;
}

export function getBlueprintRecords() {
  return records.filter(
    (r) => r.family === 'blueprints' || r.family === 'music-blueprints',
  );
}
export function getArchiveRecordByCid(cid: string) {
  return byCid.get(cid);
}
const prepared = records.map((record) => {
  const credits = record.family.endsWith('blueprints')
    ? blueprintArtistNames(record.artist, record.id)
    : [record.artist];
  const artists = Array.from(
    new Set(credits.map(normalizeArchiveSearch).filter(Boolean)),
  );
  return {
    record,
    name: normalizeArchiveSearch(record.name),
    artists,
    collection: normalizeArchiveSearch(record.collection ?? ''),
    text: normalizeArchiveSearch(
      [
        record.name,
        ...artists,
        record.description,
        record.collection,
        record.slot,
        record.blueprintId,
      ].join(' '),
    ),
    imageCid: record.image ? ipfsPath(record.image)?.split('/')[0] : undefined,
  };
});
const contracts = {
  v1: '0x6c424c25e9f1fff9642cb5b7750b0db7312c29ad',
  v2: '0xb6dae651468e9593e4581705a09c10a76ac1e0c8',
};
export const archiveCoverage = {
  total: records.length,
  counts: records.reduce<Record<string, number>>((counts, r) => {
    counts[r.family] = (counts[r.family] ?? 0) + 1;
    return counts;
  }, {}),
  generatedOn: snapshot.generatedOn,
};

export function searchArchive(
  query: string,
  family = 'all',
  page = 1,
  status = 'all',
  blueprintId?: string,
) {
  const raw = query.trim().slice(0, 300);
  const q = normalizeArchiveSearch(raw);
  const lower = raw.toLowerCase();
  const route = lower.match(
    /^(?:https?:\/\/(?:www\.)?async\.art)?\/(v[12])\/(\d+)\/?(?:[?#].*)?$/,
  );
  const layerRoute = lower.match(
    /^(?:https?:\/\/(?:www\.)?async\.art)?\/layer\/(0x[0-9a-f]{40})\/(\d+)\/?(?:[?#].*)?$/,
  );
  const qualified = lower.match(/^(0x[0-9a-f]{40})[:/](\d+)\/?$/);
  const token =
    route?.[2] ??
    layerRoute?.[2] ??
    qualified?.[2] ??
    lower.match(/^#?(\d+)$/)?.[1];
  const canonicalToken = token?.replace(/^0+(?=\d)/, '');
  const contract = route
    ? contracts[route[1] as keyof typeof contracts]
    : (layerRoute?.[1] ?? qualified?.[1]);
  const isAddress = /^0x[0-9a-f]{40}$/.test(lower);
  // Treat identifier-shaped queries as exact identifiers, including malformed case,
  // so CIDv0 can never accidentally fall through to case-insensitive text search.
  const cid =
    raw.match(
      /(?:^|\/)((?:[Qq][Mm][a-zA-Z0-9]{44}|b[a-z2-7]{20,}))(?:$|[/?#])/,
    )?.[1] ?? ipfsPath(raw)?.split('/')[0];
  const terms = q.split(' ').filter(Boolean);
  const hits = prepared.flatMap(
    ({ record, name, artists, collection, text, imageCid }) => {
      let score = 0;
      if (cid) {
        if (record.cid !== cid && imageCid !== cid) return [];
        score = record.cid === cid ? 120 : 115;
      } else if (canonicalToken !== undefined) {
        if (
          record.tokenId !== canonicalToken ||
          (contract && record.contractAddress.toLowerCase() !== contract)
        )
          return [];
        score = 110;
      } else if (isAddress) {
        if (
          record.contractAddress.toLowerCase() !== lower &&
          record.coreAddress?.toLowerCase() !== lower
        )
          return [];
        score = 100;
      } else if (q) {
        if (name === q) score = 90;
        else if (collection === q) score = 88;
        else if (artists.includes(q)) score = 85;
        else if (name.includes(q)) score = 70;
        else if (collection.includes(q)) score = 68;
        else if (artists.some((artist) => artist.includes(q))) score = 65;
        else if (
          terms.every(
            (term) =>
              name.includes(term) ||
              artists.some((artist) => artist.includes(term)),
          )
        )
          score = 50;
        else if (terms.every((term) => text.includes(term))) score = 10;
        else return [];
      }
      return [{ record, score }];
    },
  );
  const familyCounts: Record<string, number> = {};
  for (const { record } of hits)
    familyCounts[record.family] = (familyCounts[record.family] ?? 0) + 1;
  const filtered = hits.filter(
    ({ record }) =>
      (!blueprintId || record.blueprintId === blueprintId) &&
      (family === 'all' || record.family === family) &&
      (status === 'all' || displayStatus(record) === status),
  );
  filtered.sort(
    (a, b) =>
      b.score - a.score ||
      a.record.name.localeCompare(b.record.name, 'en', { numeric: true }) ||
      a.record.id.localeCompare(b.record.id),
  );
  const totalPages = Math.max(1, Math.ceil(filtered.length / 24));
  const currentPage = Math.min(
    Math.max(Number.isFinite(page) ? Math.floor(page) : 1, 1),
    totalPages,
  );
  return {
    results: filtered
      .slice((currentPage - 1) * 24, currentPage * 24)
      .map((h) => h.record),
    total: filtered.length,
    totalPages,
    page: currentPage,
    familyCounts,
  };
}
