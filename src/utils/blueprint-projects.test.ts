import { describe, expect, it } from 'vitest';
import {
  browseBlueprintProjects,
  getBlueprintProject,
  groupBlueprintProjects,
} from '@/utils/blueprint-projects';
import { getBlueprintRecords, searchArchive } from '@/utils/archive-search';

describe('Blueprint project discovery', () => {
  it('accounts for every indexed edition once, using project identity', () => {
    const result = browseBlueprintProjects();
    expect(result.allProjects).toBe(234);
    expect(result.editions).toBe(getBlueprintRecords().length);
    expect(result.projects[0].count).toBe(3000);
  });
  it('keeps identical display titles from different projects separate', () => {
    const base = getBlueprintRecords()[0];
    const groups = groupBlueprintProjects([
      {
        ...base,
        id: 'a',
        blueprintId: 'one',
        collection: undefined,
        name: 'Same #1',
      },
      {
        ...base,
        id: 'b',
        blueprintId: 'two',
        collection: undefined,
        name: 'Same #2',
      },
      {
        ...base,
        id: 'c',
        blueprintId: 'one',
        collection: undefined,
        name: 'Variant #3',
      },
    ]);
    expect(groups).toHaveLength(2);
    expect(groups.find((g) => g.id === 'one')?.count).toBe(2);
  });
  it('uses recovered collection names for projects with different edition titles', () => {
    const project = getBlueprintProject('63c6a6dcf62b887926f9359c');
    expect(project?.name).toBe('Metamorphic');
    expect(
      browseBlueprintProjects('Autonomy').projects.some(
        (p) => p.id === project?.id,
      ),
    ).toBe(true);
  });
  it('discovers Thousand Headers Coterie by its original collection title', () => {
    const id = '61b690d87b62f606e2a1dc19';
    const title = 'Thousand Headers Coterie';
    const project = getBlueprintProject(id);
    expect(project?.name).toBe(title);
    expect(project?.cover.image).toBeTruthy();
    expect(
      browseBlueprintProjects(title).projects.map((entry) => entry.id),
    ).toContain(id);
    const results = searchArchive('Alotta Money ' + title, 'blueprints');
    expect(results.total).toBe(project?.count);
    expect(results.results[0]?.blueprintId).toBe(id);
    expect(searchArchive('THC #0002', 'blueprints').results[0]?.tokenId).toBe(
      '1292',
    );
  });
  it('includes all 1,000 Coterie editions and finds recovered artwork by contract and token', () => {
    const id = '61b690d87b62f606e2a1dc19';
    const contract = '0xc143bbfcdbdbed6d454803804752a064a622c1f3';
    const page = searchArchive('', 'blueprints', 42, 'all', id);
    expect(page.total).toBe(1000);
    expect(page.totalPages).toBe(42);
    expect(page.results).toHaveLength(16);
    for (const [tokenId, name] of [
      ['1436', 'THC #0145'],
      ['2004', 'Just "i"'],
      ['2288', 'THC #0997'],
    ]) {
      expect(
        searchArchive(`${contract}:${tokenId}`, 'blueprints').results[0],
      ).toMatchObject({
        name,
        blueprintId: id,
        metadataLocal: true,
        metadataVerified: true,
        image: expect.stringMatching(/^ipfs:\/\//),
      });
    }
    expect(
      searchArchive(`${contract}:2290`, 'blueprints').results[0]?.blueprintId,
    ).not.toBe(id);
  });
  it('finds Blueprint projects and editions by names, handles and credited collaborators', () => {
    const coterieId = '61b690d87b62f606e2a1dc19';
    for (const query of ['Alotta Money', '@alottamoney']) {
      expect(
        browseBlueprintProjects(query, 'largest', 1, 'blueprints').projects.map(
          (p) => p.id,
        ),
      ).toContain(coterieId);
      expect(
        searchArchive(query, 'blueprints', 1, 'all', coterieId).total,
      ).toBe(getBlueprintProject(coterieId)?.count);
    }
    const projectId = '631a241d6ec7383141d725e4';
    expect(
      browseBlueprintProjects(
        'Genzo',
        'largest',
        1,
        'music-blueprints',
      ).projects.map((p) => p.id),
    ).toContain(projectId);
    expect(
      searchArchive('Genzo Horizon', 'music-blueprints', 1, 'all', projectId)
        .total,
    ).toBeGreaterThan(0);
    expect(
      searchArchive('achilleas Save-As Guy', 'dynamic-blueprints').results.some(
        (record) => record.artist === 'gremplin',
      ),
    ).toBe(true);
  });
  it('finds artists without accent sensitivity and paginates projects without overlap', () => {
    expect(
      browseBlueprintProjects('Des Lucrece').projects.some(
        (p) => p.name === 'Defy',
      ),
    ).toBe(true);
    const first = browseBlueprintProjects('', 'name', 1);
    const second = browseBlueprintProjects('', 'name', 2);
    expect(first.projects).toHaveLength(24);
    expect(
      second.projects.every((p) => !first.projects.some((a) => a.id === p.id)),
    ).toBe(true);
    expect(browseBlueprintProjects('', 'name', -1).page).toBe(1);
  });
  it('constrains edition search and pagination to the exact project', () => {
    const id = '61b6c374bd2df4be86ef7aa5';
    const first = searchArchive('', 'blueprints', 1, 'all', id);
    const second = searchArchive('', 'blueprints', 2, 'all', id);
    expect(first.total).toBe(625);
    expect(first.results.every((r) => r.blueprintId === id)).toBe(true);
    expect(
      second.results.every((r) => !first.results.some((a) => a.id === r.id)),
    ).toBe(true);
    expect(searchArchive('Autonomy', 'blueprints', 1, 'all', id).total).toBe(0);
    expect(getBlueprintProject('unknown')).toBeUndefined();
  });
});
