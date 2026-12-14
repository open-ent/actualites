/**
 * Lectures nécessaires au panneau « Périmètre de diffusion ».
 *
 * Toutes existent déjà côté socle ou module (aucune route ajoutée) :
 * - `/directory/structure/admin/list` : établissements administrés par l'usager
 *   (noms) ;
 * - `/directory/group/admin/list?type=ProfileGroup&structureId=…` : groupes de
 *   profil d'un établissement — réservé à ses administrateurs (AdminFilter), donc
 *   à l'ADML de l'établissement ;
 * - `/actualites/api/v1/infos/:id/shares` SANS paramètre `search` : le socle y
 *   renvoie tous les groupes de profil visibles de l'usager. C'est ce qui dit, avant
 *   enregistrement, si un groupe sera accepté par le partage.
 *
 * `fetch` plutôt que `odeServices.http()` : les appels partent en parallèle, et
 * le statut de la réponse partagée (`latestResponse`) de ce dernier ne s'y prête pas.
 */
import { baseUrlAPI } from '~/services';
import { isPerimeterProfile, PerimeterStructure } from './perimeter';

async function getJson<T>(url: string): Promise<T> {
  const response = await fetch(url, {
    credentials: 'same-origin',
    headers: { Accept: 'application/json' },
  });
  const contentType = response.headers.get('Content-Type') ?? '';
  if (!response.ok || !contentType.includes('json')) {
    throw new Error(`${url} → HTTP ${response.status}`);
  }
  return (await response.json()) as T;
}

interface AdminStructure {
  id: string;
  name: string;
}

interface AdminGroup {
  id: string;
  name: string;
  filter?: string;
}

interface VisibleGroups {
  groups?: { visibles?: Array<{ id: string }> };
}

/** Contenu du panneau : établissements proposés, et ceux qui n'ont pu être lus. */
export interface LoadedPerimeter {
  structures: PerimeterStructure[];
  /** Établissements du périmètre dont les groupes sont illisibles (nom, ou identifiant à défaut). */
  unreadable: string[];
}

/**
 * Établissements du périmètre avec leurs groupes de profil et la visibilité de
 * chacun. Un établissement dont les groupes sont illisibles (pas administrateur
 * local, double authentification requise…) ne fait pas échouer tout le panneau :
 * il est rendu dans `unreadable`, pour que le panneau le signale au lieu de le
 * taire.
 */
export async function loadPerimeter(
  structureIds: string[],
  infoId: number,
): Promise<LoadedPerimeter> {
  const [adminStructures, visible] = await Promise.all([
    getJson<AdminStructure[]>('/directory/structure/admin/list').catch(
      () => [] as AdminStructure[],
    ),
    getJson<VisibleGroups>(`${baseUrlAPI}/infos/${infoId}/shares`),
  ]);
  const visibleIds = new Set((visible.groups?.visibles ?? []).map((g) => g.id));
  const unreadable: string[] = [];

  const structures = await Promise.all(
    structureIds.map(async (structureId) => {
      try {
        const groups = await getJson<AdminGroup[]>(
          `/directory/group/admin/list?type=ProfileGroup&structureId=${encodeURIComponent(structureId)}`,
        );
        const profileGroups = groups.filter((g) =>
          isPerimeterProfile(g.filter),
        );
        if (profileGroups.length === 0) return null;
        const name =
          adminStructures.find((s) => s.id === structureId)?.name ??
          // Repli : « <établissement>-Relative » → « <établissement> ».
          profileGroups[0].name.replace(/-[^-]+$/, '');
        const structure: PerimeterStructure = {
          id: structureId,
          name,
          groups: profileGroups.map((g) => ({
            id: g.id,
            name: g.name,
            profile:
              g.filter as PerimeterStructure['groups'][number]['profile'],
            visible: visibleIds.has(g.id),
          })),
        };
        return structure;
      } catch {
        unreadable.push(
          adminStructures.find((s) => s.id === structureId)?.name ??
            structureId,
        );
        return null;
      }
    }),
  );

  return {
    structures: structures
      .filter((s): s is PerimeterStructure => s !== null)
      .sort((a, b) => a.name.localeCompare(b.name, 'fr')),
    unreadable: unreadable.sort((a, b) => a.localeCompare(b, 'fr')),
  };
}

/** Groupes enregistrés sur l'actualité (`checked`), relus après le partage. */
export async function loadCheckedGroups(
  infoId: number | string,
): Promise<Record<string, string[]>> {
  const share = await getJson<{
    groups?: { checked?: Record<string, string[]> };
  }>(`${baseUrlAPI}/infos/${infoId}/shares?search=`);
  return share.groups?.checked ?? {};
}
