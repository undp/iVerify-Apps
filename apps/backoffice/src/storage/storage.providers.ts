import { Provider } from '@nestjs/common';
import { ObjectStorage } from './object-storage';
import { S3ObjectStorage } from './s3-object-storage';

/** Everything asks for an ObjectStorage; today S3 is what it gets. */
export const storageProviders: Provider[] = [
  S3ObjectStorage,
  { provide: ObjectStorage, useExisting: S3ObjectStorage },
];
