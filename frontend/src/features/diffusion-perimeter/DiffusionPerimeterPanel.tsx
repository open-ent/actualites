import { Alert, Checkbox, Heading } from '@open-ent/react';
import { useI18n } from '~/hooks/useI18n';
import { PERIMETER_PROFILES, PerimeterProfile } from './perimeter';
import { DiffusionPerimeterState } from './useDiffusionPerimeter';

/**
 * Panneau « Périmètre de diffusion » de l'étape « Droits » de la création d'une
 * actualité. Proposé aux seuls usagers qui administrent au moins deux
 * établissements ; il complète la fenêtre de partage (sans la remplacer) : les
 * groupes qu'il retient y sont ajoutés en lecture à l'enregistrement.
 */
export function DiffusionPerimeterPanel({
  perimeter,
  disabled,
}: {
  perimeter: DiffusionPerimeterState;
  disabled?: boolean;
}) {
  const { t } = useI18n();
  const {
    structures,
    unreadableStructures,
    isLoading,
    isError,
    selectedStructureIds,
    selectedProfiles,
    toggleStructure,
    toggleAllStructures,
    toggleProfile,
    groupsToShare,
    notShareable,
    droppedGroups,
  } = perimeter;

  const profileLabel = (profile: PerimeterProfile) =>
    t(`actualites.diffusion.profile.${profile}`);
  const structureName = (structureId: string) =>
    structures.find((s) => s.id === structureId)?.name ?? '';
  const groupLabel = (groupId: string) => {
    for (const s of structures) {
      const g = s.groups.find((group) => group.id === groupId);
      if (g) return `${profileLabel(g.profile)} · ${s.name}`;
    }
    return groupId;
  };

  const allSelected =
    structures.length > 0 && selectedStructureIds.length === structures.length;

  return (
    <section
      className="border rounded-3 p-16 w-100"
      data-testid="diffusion-perimeter-panel"
      aria-labelledby="diffusion-perimeter-title"
    >
      <Heading
        level="h2"
        headingStyle="h4"
        id="diffusion-perimeter-title"
        className="mb-8"
      >
        {t('actualites.diffusion.title')}
      </Heading>
      <p className="mb-16">{t('actualites.diffusion.intro')}</p>

      {isLoading && (
        <p className="text-gray-700" aria-busy="true">
          {t('actualites.diffusion.loading')}
        </p>
      )}
      {isError && (
        <Alert type="danger">{t('actualites.diffusion.error.load')}</Alert>
      )}

      {!isLoading && !isError && unreadableStructures.length > 0 && (
        // L'Alert du socle ne transmet pas data-testid : on le porte sur un conteneur.
        <div className="mb-16" data-testid="diffusion-perimeter-unreadable">
          <Alert type="warning">
            <p className="mb-8">{t('actualites.diffusion.unreadable')}</p>
            <ul className="mb-0">
              {unreadableStructures.map((name) => (
                <li key={name}>{name}</li>
              ))}
            </ul>
          </Alert>
        </div>
      )}

      {!isLoading && !isError && (
        <div className="row gy-16">
          <fieldset className="col-12 col-md-7" disabled={disabled}>
            <legend className="fs-6 fw-bold mb-8">
              {t('actualites.diffusion.structures')}
            </legend>
            <Checkbox
              label={t('actualites.diffusion.allStructures')}
              checked={allSelected}
              indeterminate={selectedStructureIds.length > 0 && !allSelected}
              onChange={toggleAllStructures}
              data-testid="diffusion-perimeter-structure-all"
            />
            <ul className="list-unstyled mt-8 mb-0 ms-16">
              {structures.map((structure) => (
                <li key={structure.id} className="mb-4">
                  <Checkbox
                    label={structure.name}
                    checked={selectedStructureIds.includes(structure.id)}
                    onChange={() => toggleStructure(structure.id)}
                    data-testid={`diffusion-perimeter-structure-${structure.id}`}
                  />
                </li>
              ))}
            </ul>
          </fieldset>

          <fieldset className="col-12 col-md-5" disabled={disabled}>
            <legend className="fs-6 fw-bold mb-8">
              {t('actualites.diffusion.profiles')}
            </legend>
            <ul className="list-unstyled mb-0">
              {PERIMETER_PROFILES.map((profile) => (
                <li key={profile} className="mb-4">
                  <Checkbox
                    label={profileLabel(profile)}
                    checked={selectedProfiles.includes(profile)}
                    onChange={() => toggleProfile(profile)}
                    data-testid={`diffusion-perimeter-profile-${profile}`}
                  />
                </li>
              ))}
            </ul>
          </fieldset>
        </div>
      )}

      {groupsToShare.length > 0 && (
        <div className="mt-16" data-testid="diffusion-perimeter-summary">
          <p className="fw-bold mb-8">
            {t('actualites.diffusion.summary', {
              count: groupsToShare.length,
            })}
          </p>
          <ul className="mb-0">
            {groupsToShare.map((group) => (
              <li key={group.id}>{groupLabel(group.id)}</li>
            ))}
          </ul>
        </div>
      )}

      {notShareable.length > 0 && (
        // L'Alert du socle ne transmet pas data-testid : on le porte sur un conteneur.
        <div className="mt-16" data-testid="diffusion-perimeter-not-visible">
          <Alert type="warning">
            <p className="mb-8">{t('actualites.diffusion.notVisible')}</p>
            <ul className="mb-0">
              {notShareable.map((target) => (
                <li key={`${target.structureId}-${target.profile}`}>
                  {`${profileLabel(target.profile)} · ${structureName(target.structureId)}`}
                  {!target.group && ` (${t('actualites.diffusion.noGroup')})`}
                </li>
              ))}
            </ul>
          </Alert>
        </div>
      )}

      {droppedGroups.length > 0 && (
        // L'Alert du socle ne transmet pas data-testid : on le porte sur un conteneur.
        <div className="mt-16" data-testid="diffusion-perimeter-dropped">
          <Alert type="danger">
            <p className="mb-8">{t('actualites.diffusion.dropped')}</p>
            <ul className="mb-0">
              {droppedGroups.map((group) => (
                <li key={group.id}>{groupLabel(group.id)}</li>
              ))}
            </ul>
          </Alert>
        </div>
      )}
    </section>
  );
}
