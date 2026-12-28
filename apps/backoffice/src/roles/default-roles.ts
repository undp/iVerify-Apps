import { Permission, PERMISSIONS } from '../common/permissions';

export interface DefaultRole {
  key: string;
  name: string;
  description: string;
  /** The name and description in the other delivered languages (English is `name` and `description`) */
  texts: Record<'fr' | 'es', { name: string; description: string }>;
  permissions: Permission[];
}

/**
 * The roles a new country starts with, matching the ToR. Admins can change or
 * remove them afterwards; they are only created when no role of that name exists.
 */
export const DEFAULT_ROLES: DefaultRole[] = [
  {
    key: 'ADMIN',
    name: 'Admin',
    description:
      'Full control, including users, roles, configuration and unpublishing',
    texts: {
      fr: {
        name: 'Administrateur',
        description:
          'Contrôle total, y compris les utilisateurs, les rôles, la configuration et le retrait de publication',
      },
      es: {
        name: 'Administrador',
        description:
          'Control total, incluidos usuarios, roles, configuración y retirada de publicaciones',
      },
    },
    permissions: [...PERMISSIONS],
  },
  {
    key: 'SUPERVISOR',
    name: 'Supervisor',
    description:
      'Admits intakes, assigns stories, gives final approval and publishes',
    texts: {
      fr: {
        name: 'Superviseur',
        description:
          'Admet les soumissions, attribue les dossiers, donne l’approbation finale et publie',
      },
      es: {
        name: 'Supervisor',
        description:
          'Admite entradas, asigna historias, da la aprobación final y publica',
      },
    },
    permissions: [
      'intake.view',
      'intake.manage',
      'intake.view_contact',
      'story.view',
      'story.view_all',
      'story.assign',
      'story.edit',
      'story.review',
      'story.set_verdict',
      'story.publish',
      'story.archive',
    ],
  },
  {
    key: 'EDITOR',
    name: 'Editor',
    description: 'Reviews stories and sets the verdict',
    texts: {
      fr: {
        name: 'Éditeur',
        description: 'Relit les dossiers et fixe le verdict',
      },
      es: {
        name: 'Editor',
        description: 'Revisa las historias y fija el veredicto',
      },
    },
    permissions: [
      'intake.view',
      'story.view',
      'story.view_all',
      'story.edit',
      'story.review',
      'story.set_verdict',
    ],
  },
  {
    key: 'FACT_CHECKER',
    name: 'Fact-Checker',
    description: 'Researches claims and writes the report',
    texts: {
      fr: {
        name: 'Vérificateur',
        description: 'Enquête sur les affirmations et rédige le rapport',
      },
      es: {
        name: 'Verificador',
        description: 'Investiga las afirmaciones y redacta el informe',
      },
    },
    permissions: ['story.view', 'story.edit'],
  },
  {
    key: 'SENIOR_SUPERVISOR',
    name: 'Senior Supervisor',
    description:
      'Like the Supervisor, and may also handle stories flagged as Sensitive',
    texts: {
      fr: {
        name: 'Superviseur senior',
        description:
          'Comme le Superviseur, et peut aussi traiter les dossiers marqués comme sensibles',
      },
      es: {
        name: 'Supervisor sénior',
        description:
          'Como el Supervisor, y también puede tratar las historias marcadas como sensibles',
      },
    },
    permissions: [
      'intake.view',
      'intake.manage',
      'intake.view_contact',
      'story.view',
      'story.view_all',
      'story.assign',
      'story.edit',
      'story.review',
      'story.set_verdict',
      'story.handle_sensitive',
      'story.publish',
      'story.archive',
    ],
  },
  {
    key: 'SENIOR_FACT_CHECKER',
    name: 'Senior Fact-Checker',
    description:
      'Like the Fact-Checker, and may also work on stories flagged as Sensitive',
    texts: {
      fr: {
        name: 'Vérificateur senior',
        description:
          'Comme le Vérificateur, et peut aussi traiter les dossiers marqués comme sensibles',
      },
      es: {
        name: 'Verificador sénior',
        description:
          'Como el Verificador, y también puede trabajar en las historias marcadas como sensibles',
      },
    },
    permissions: ['story.view', 'story.edit', 'story.handle_sensitive'],
  },
  {
    key: 'SENIOR_EDITOR',
    name: 'Senior Editor',
    description:
      'Like the Editor, and may also review stories flagged as Sensitive',
    texts: {
      fr: {
        name: 'Éditeur senior',
        description:
          'Comme l’Éditeur, et peut aussi relire les dossiers marqués comme sensibles',
      },
      es: {
        name: 'Editor sénior',
        description:
          'Como el Editor, y también puede revisar las historias marcadas como sensibles',
      },
    },
    permissions: [
      'intake.view',
      'story.view',
      'story.view_all',
      'story.edit',
      'story.review',
      'story.set_verdict',
      'story.handle_sensitive',
    ],
  },
];
