/**
 * Périmètre de diffusion d'une actualité (parcours 1.7 du CRT ÉCLAT-BFC Lot 1).
 *
 * Un administrateur de plusieurs établissements (fonctions ADMIN_LOCAL et
 * ADMIN_COLLECTIVITE, typiquement le référent ENT d'une collectivité) coche des
 * établissements et des publics ; le choix se traduit en partage EN LECTURE aux
 * groupes de profil correspondants (« Parents de l'établissement X »…), ajoutés aux
 * droits que la fenêtre de partage enregistre déjà. Aucune route ni aucun droit
 * applicatif nouveau : c'est l'appel de partage existant du module qui écrit.
 *
 * Ce fichier ne contient que de la logique pure (testée dans perimeter.test.ts).
 */
import type { ShareRight, ShareRightAction } from '@open-ent/client';

/** Fonctions dont le périmètre (scope) définit les établissements proposés. */
export const PERIMETER_FUNCTIONS = [
  'ADMIN_LOCAL',
  'ADMIN_COLLECTIVITE',
] as const;

/** Publics proposés, dans l'ordre d'affichage. `filter` = filtre du ProfileGroup. */
export const PERIMETER_PROFILES = [
  'Relative',
  'Student',
  'Teacher',
  'Personnel',
] as const;
export type PerimeterProfile = (typeof PERIMETER_PROFILES)[number];

/** Public coché par défaut : l'actualité est destinée aux familles. */
export const DEFAULT_PROFILES: PerimeterProfile[] = ['Relative'];

/** Nombre minimal d'établissements pour que le panneau ait un sens. */
export const MIN_PERIMETER_STRUCTURES = 2;

export interface PerimeterGroup {
  id: string;
  name: string;
  profile: PerimeterProfile;
  /** Le groupe est-il visible de l'usager (règles de communication) ? */
  visible: boolean;
}

export interface PerimeterStructure {
  id: string;
  name: string;
  groups: PerimeterGroup[];
}

export interface PerimeterTarget {
  structureId: string;
  structureName: string;
  profile: PerimeterProfile;
  /** Absent : l'établissement n'a pas de groupe pour ce public. */
  group?: PerimeterGroup;
}

type SessionFunctions =
  | Record<string, { code?: string; scope?: string[] } | undefined>
  | undefined
  | null;

/**
 * Identifiants des établissements administrés : union des scopes des fonctions
 * ADMIN_LOCAL et ADMIN_COLLECTIVITE de la session, sans doublon, ordre conservé.
 */
export function getPerimeterStructureIds(
  functions: SessionFunctions,
): string[] {
  const ids: string[] = [];
  for (const code of PERIMETER_FUNCTIONS) {
    for (const id of functions?.[code]?.scope ?? []) {
      if (id && !ids.includes(id)) ids.push(id);
    }
  }
  return ids;
}

export function isPerimeterProfile(
  filter: unknown,
): filter is PerimeterProfile {
  return (
    typeof filter === 'string' &&
    (PERIMETER_PROFILES as readonly string[]).includes(filter)
  );
}

/**
 * Croise les établissements cochés et les publics cochés. Une ligne par couple,
 * avec le groupe de profil s'il existe (et sa visibilité).
 */
export function computeTargets(
  structures: PerimeterStructure[],
  selectedStructureIds: string[],
  selectedProfiles: PerimeterProfile[],
): PerimeterTarget[] {
  const targets: PerimeterTarget[] = [];
  for (const structure of structures) {
    if (!selectedStructureIds.includes(structure.id)) continue;
    for (const profile of PERIMETER_PROFILES) {
      if (!selectedProfiles.includes(profile)) continue;
      targets.push({
        structureId: structure.id,
        structureName: structure.name,
        profile,
        group: structure.groups.find((g) => g.profile === profile),
      });
    }
  }
  return targets;
}

/** Groupes réellement partageables : existants et visibles de l'usager. */
export function shareableGroups(targets: PerimeterTarget[]): PerimeterGroup[] {
  return targets
    .map((t) => t.group)
    .filter((g): g is PerimeterGroup => !!g && g.visible);
}

/** Couples écartés d'avance : groupe absent ou non visible. */
export function unshareableTargets(
  targets: PerimeterTarget[],
): PerimeterTarget[] {
  return targets.filter((t) => !t.group || !t.group.visible);
}

/**
 * Ajoute la lecture aux groupes du périmètre dans la liste de droits que la
 * fenêtre de partage s'apprête à enregistrer. Un groupe déjà présent garde ses
 * actions (on n'y ajoute la lecture que si elle manque) : le périmètre n'enlève
 * jamais rien.
 */
export function mergePerimeterRights(
  rights: ShareRight[],
  groups: Array<Pick<PerimeterGroup, 'id' | 'name'> & { displayName?: string }>,
  readAction: ShareRightAction,
): ShareRight[] {
  const merged = rights.map((r) => ({ ...r, actions: [...r.actions] }));
  for (const group of groups) {
    const existing = merged.find((r) => r.id === group.id);
    if (existing) {
      if (!existing.actions.some((a) => a.id === readAction.id)) {
        existing.actions.push(readAction);
      }
      continue;
    }
    merged.push({
      id: group.id,
      type: 'group',
      displayName: group.displayName ?? group.name,
      avatarUrl: '',
      directoryUrl: '',
      actions: [readAction],
    });
  }
  return merged;
}

/**
 * Groupes demandés que le serveur n'a pas retenus. Le partage du socle écarte
 * SANS ERREUR (réponse 200, simple avertissement dans les journaux) un groupe que
 * l'usager ne « voit » pas d'après les règles de communication : on relit donc
 * les droits enregistrés pour le signaler.
 */
export function droppedGroupIds(
  requestedIds: string[],
  checkedGroups: Record<string, unknown> | undefined | null,
): string[] {
  const saved = new Set(Object.keys(checkedGroups ?? {}));
  return requestedIds.filter((id) => !saved.has(id));
}
