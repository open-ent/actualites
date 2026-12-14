import { afterEach, describe, expect, test, vi } from 'vitest';
import { loadPerimeter } from './perimeterService';

vi.mock('~/services', () => ({ baseUrlAPI: '/actualites/api/v1' }));

const json = (body: unknown) =>
  new Response(JSON.stringify(body), {
    status: 200,
    headers: { 'Content-Type': 'application/json' },
  });

/** Réponse d'une route d'administration qui exige la double authentification. */
const mfaRedirect = () =>
  new Response('<html></html>', {
    status: 200,
    headers: { 'Content-Type': 'text/html' },
  });

afterEach(() => vi.unstubAllGlobals());

describe('loadPerimeter', () => {
  test('un établissement aux groupes illisibles est signalé, pas tu', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) => {
        if (url === '/directory/structure/admin/list')
          return json([
            { id: 'a', name: 'École A' },
            { id: 'b', name: 'École B' },
          ]);
        if (url.startsWith('/actualites/api/v1/infos/'))
          return json({ groups: { visibles: [{ id: 'a-rel' }] } });
        if (url.endsWith('structureId=a'))
          return json([
            { id: 'a-rel', name: 'École A-Relative', filter: 'Relative' },
          ]);
        return mfaRedirect();
      }),
    );

    const { structures, unreadable } = await loadPerimeter(['a', 'b'], 1);

    expect(structures.map((s) => s.id)).toEqual(['a']);
    expect(structures[0].groups[0]).toMatchObject({
      id: 'a-rel',
      visible: true,
    });
    expect(unreadable).toEqual(['École B']);
  });

  test("sans nom connu, l'établissement illisible est signalé par son identifiant", async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) => {
        if (url.startsWith('/actualites/api/v1/infos/')) return json({});
        return mfaRedirect();
      }),
    );

    const { structures, unreadable } = await loadPerimeter(['x'], 1);

    expect(structures).toEqual([]);
    expect(unreadable).toEqual(['x']);
  });
});
