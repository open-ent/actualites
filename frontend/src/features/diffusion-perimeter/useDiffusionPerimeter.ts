import { odeServices, ShareRight, ShareUrls } from '@open-ent/client';
import { useUser } from '@open-ent/react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { useMemo, useState } from 'react';
import {
  computeTargets,
  DEFAULT_PROFILES,
  droppedGroupIds,
  getPerimeterStructureIds,
  mergePerimeterRights,
  MIN_PERIMETER_STRUCTURES,
  PerimeterGroup,
  PerimeterProfile,
  shareableGroups,
  unshareableTargets,
} from './perimeter';
import { loadCheckedGroups, loadPerimeter } from './perimeterService';

/** Message d'erreur relayé par la fenêtre de partage (espace de noms explicite). */
export const PERIMETER_NOT_APPLIED_ERROR =
  'actualites:actualites.diffusion.error.notApplied';

/**
 * État du panneau « Périmètre de diffusion » pour une actualité.
 * `enabled` vaut faux tant que l'usager n'administre pas au moins deux
 * établissements (ADMIN_LOCAL / ADMIN_COLLECTIVITE) : rien n'est alors chargé.
 */
export function useDiffusionPerimeter(infoId: number) {
  const { user } = useUser();
  const structureIds = useMemo(
    () =>
      getPerimeterStructureIds(
        (user?.functions ?? null) as Parameters<
          typeof getPerimeterStructureIds
        >[0],
      ),
    [user?.functions],
  );
  const enabled = structureIds.length >= MIN_PERIMETER_STRUCTURES;

  const query = useQuery({
    queryKey: ['actualites', 'diffusion-perimeter', infoId, structureIds],
    queryFn: () => loadPerimeter(structureIds, infoId),
    enabled,
    staleTime: 5 * 60 * 1000,
  });
  const structures = useMemo(() => query.data?.structures ?? [], [query.data]);
  const unreadableStructures = useMemo(
    () => query.data?.unreadable ?? [],
    [query.data],
  );

  const [selectedStructureIds, setSelectedStructureIds] = useState<string[]>(
    [],
  );
  const [selectedProfiles, setSelectedProfiles] =
    useState<PerimeterProfile[]>(DEFAULT_PROFILES);
  const [droppedGroups, setDroppedGroups] = useState<PerimeterGroup[]>([]);

  const targets = useMemo(
    () => computeTargets(structures, selectedStructureIds, selectedProfiles),
    [structures, selectedStructureIds, selectedProfiles],
  );
  const groupsToShare = useMemo(() => shareableGroups(targets), [targets]);
  const notShareable = useMemo(() => unshareableTargets(targets), [targets]);

  const toggle = <T>(list: T[], value: T) =>
    list.includes(value) ? list.filter((v) => v !== value) : [...list, value];

  return {
    /** Le panneau doit-il être proposé à cet usager ? */
    enabled,
    isLoading: query.isLoading,
    isError: query.isError,
    structures,
    /** Établissements du périmètre dont les groupes n'ont pu être lus. */
    unreadableStructures,
    selectedStructureIds,
    selectedProfiles,
    toggleStructure: (id: string) => {
      setDroppedGroups([]);
      setSelectedStructureIds((ids) => toggle(ids, id));
    },
    toggleAllStructures: () => {
      setDroppedGroups([]);
      setSelectedStructureIds((ids) =>
        ids.length === structures.length ? [] : structures.map((s) => s.id),
      );
    },
    toggleProfile: (profile: PerimeterProfile) => {
      setDroppedGroups([]);
      setSelectedProfiles((profiles) => toggle(profiles, profile));
    },
    targets,
    groupsToShare,
    notShareable,
    droppedGroups,
    setDroppedGroups,
  };
}

export type DiffusionPerimeterState = ReturnType<typeof useDiffusionPerimeter>;

/**
 * Mutation passée à `ShareResources` (prop `shareResource`) : la fenêtre de
 * partage enregistre ses droits PLUS la lecture pour les groupes du périmètre, par
 * le même appel (`PUT /actualites/api/v1/infos/:id/shares`). Les droits sont
 * ensuite relus : un groupe écarté en silence par le socle fait échouer
 * l'enregistrement, ce qui interrompt la publication et laisse le panneau le
 * signaler.
 */
export function usePerimeterShareMutation(
  perimeter: DiffusionPerimeterState,
  shareUrls: ShareUrls,
  onError?: () => void,
) {
  const { groupsToShare, setDroppedGroups } = perimeter;
  return useMutation({
    onError,
    mutationFn: async ({
      resourceId,
      rights,
    }: {
      resourceId: string;
      rights: ShareRight[];
    }) => {
      const merged = mergePerimeterRights(rights, groupsToShare, {
        id: 'read',
        displayName: 'read',
      });
      const result = await odeServices
        .share()
        .saveRights('actualites', resourceId, merged, shareUrls);
      if (result && 'error' in result) return result;
      if (groupsToShare.length === 0) return result;

      const dropped = droppedGroupIds(
        groupsToShare.map((g) => g.id),
        await loadCheckedGroups(resourceId),
      );
      if (dropped.length > 0) {
        setDroppedGroups(groupsToShare.filter((g) => dropped.includes(g.id)));
        throw { error: PERIMETER_NOT_APPLIED_ERROR };
      }
      setDroppedGroups([]);
      return result;
    },
  });
}
