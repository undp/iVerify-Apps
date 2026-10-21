import { Injectable } from "@nestjs/common";

@Injectable()
export class TriageConfig{
    readonly enableRadioMessages: string = process.env.ENABLE_RADIO_MESSAGE || "false";
    readonly originalPostTimeField: string = process.env.ORIGINAL_POST_TIME_FIELD || "Original Reported Date";
    readonly checkRadioTag: string = process.env.CHECK_RADIO_TAG;

    /** The back office, as reached from here (inside the private network), for example http://backoffice:3336 */
    readonly backofficeUrl: string | undefined = process.env.BACKOFFICE_URL || undefined;
    readonly backofficeTimeoutMs: number = Number(process.env.BACKOFFICE_TIMEOUT_MS) || 15000;
    /** Where the bucket for files sent with a submission is */
    readonly submissionsBucket: string = process.env.S3_BUCKET || process.env.AWS_BUCKET_NAME || 'iverify-prod-cd-web';
    readonly submissionsKeyPrefix: string = process.env.S3_KEY_PREFIX ?? '';

    /**
     * Where submissions go: the back office, or Meedan Check for a country that has not cut over yet. INTAKE_TARGET
     * says so; without it the back office is used when BACKOFFICE_URL is set, and Meedan Check otherwise.
     */
    get intakeTarget(): 'backoffice' | 'meedan' {
        const asked = process.env.INTAKE_TARGET?.trim().toLowerCase();
        if (asked === 'backoffice' || asked === 'meedan') return asked;
        return this.backofficeUrl ? 'backoffice' : 'meedan';
    }
}
