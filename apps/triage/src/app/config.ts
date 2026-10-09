import { Injectable } from "@nestjs/common";

@Injectable()
export class TriageConfig{
    readonly enableRadioMessages: string = process.env.ENABLE_RADIO_MESSAGE || "false";
    readonly originalPostTimeField: string = process.env.ORIGINAL_POST_TIME_FIELD || "Original Reported Date";
    readonly checkRadioTag: string = process.env.CHECK_RADIO_TAG;
}
