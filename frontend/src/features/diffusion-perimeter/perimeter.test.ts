import {
  computeTargets,
  droppedGroupIds,
  getPerimeterStructureIds,
  mergePerimeterRights,
  PerimeterStructure,
  shareableGroups,
  unshareableTargets,
} from './perimeter';

const read = { id: 'read' as const, displayName: 'read' as const };

const structures: PerimeterStructure[] = [
  {
    id: 'college',
    name: 'Collège Malraux',
    groups: [
      {
        id: 'c-rel',
        name: 'Collège-Relative',
        profile: 'Relative',
        visible: true,
      },
      {
        id: 'c-stu',
        name: 'Collège-Student',
        profile: 'Student',
        visible: false,
      },
    ],
  },
  {
    id: 'lycee',
    name: 'Lycée Carnot',
    groups: [
      {
        id: 'l-rel',
        name: 'Lycée-Relative',
        profile: 'Relative',
        visible: true,
      },
    ],
  },
  { id: 'ecole', name: 'École', groups: [] },
];

describe('Périmètre de diffusion', () => {
  test('établissements = union des scopes ADMIN_LOCAL et ADMIN_COLLECTIVITE, sans doublon', () => {
    expect(
      getPerimeterStructureIds({
        ADMIN_LOCAL: { code: 'ADMIN_LOCAL', scope: ['a', 'b'] },
        ADMIN_COLLECTIVITE: { code: 'ADMIN_COLLECTIVITE', scope: ['b', 'c'] },
        SUPER_ADMIN: { code: 'SUPER_ADMIN', scope: ['z'] },
      }),
    ).toEqual(['a', 'b', 'c']);
    expect(getPerimeterStructureIds(undefined)).toEqual([]);
    expect(
      getPerimeterStructureIds({ ADMIN_LOCAL: { code: 'ADMIN_LOCAL' } }),
    ).toEqual([]);
  });

  test('croise établissements et publics cochés', () => {
    const targets = computeTargets(
      structures,
      ['college', 'lycee'],
      ['Relative', 'Student'],
    );
    expect(targets.map((t) => `${t.structureId}/${t.profile}`)).toEqual([
      'college/Relative',
      'college/Student',
      'lycee/Relative',
      'lycee/Student',
    ]);
    expect(shareableGroups(targets).map((g) => g.id)).toEqual([
      'c-rel',
      'l-rel',
    ]);
    // Élèves du collège : non visible ; élèves du lycée : pas de groupe.
    expect(
      unshareableTargets(targets).map((t) => `${t.structureId}/${t.profile}`),
    ).toEqual(['college/Student', 'lycee/Student']);
  });

  test('aucun établissement coché : aucun groupe', () => {
    expect(computeTargets(structures, [], ['Relative'])).toEqual([]);
  });

  test('ajoute la lecture sans retirer ni dupliquer les droits existants', () => {
    const rights = [
      {
        id: 'c-rel',
        type: 'group' as const,
        displayName: 'Parents du collège',
        avatarUrl: '',
        directoryUrl: '',
        actions: [{ id: 'comment' as const, displayName: 'comment' as const }],
      },
      {
        id: 'user-1',
        type: 'user' as const,
        displayName: 'Jean',
        avatarUrl: '',
        directoryUrl: '',
        actions: [read],
      },
    ];
    const merged = mergePerimeterRights(
      rights,
      [
        { id: 'c-rel', name: 'Collège-Relative' },
        { id: 'l-rel', name: 'Lycée-Relative' },
      ],
      read,
    );
    expect(
      merged.find((r) => r.id === 'c-rel')?.actions.map((a) => a.id),
    ).toEqual(['comment', 'read']);
    expect(merged.find((r) => r.id === 'user-1')?.actions).toEqual([read]);
    expect(merged.find((r) => r.id === 'l-rel')).toMatchObject({
      type: 'group',
      actions: [read],
    });
    // L'entrée d'origine n'est pas modifiée en place.
    expect(rights[0].actions).toHaveLength(1);
    // Idempotent.
    expect(
      mergePerimeterRights(merged, [{ id: 'l-rel', name: 'x' }], read),
    ).toHaveLength(3);
  });

  test('repère les groupes écartés en silence par le partage', () => {
    expect(droppedGroupIds(['a', 'b'], { a: ['read'] })).toEqual(['b']);
    expect(droppedGroupIds(['a'], undefined)).toEqual(['a']);
    expect(droppedGroupIds([], {})).toEqual([]);
  });
});
