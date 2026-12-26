import type { PaymentMethod } from '../../../database/entities';
import { badRequest } from '../../../shared/errors';
import { readPhoto } from '../../../shared/photos';

export type PaymentEvidenceInput = {
  method: PaymentMethod;
  /** A JPEG picture in Base64. */
  photo?: string;
  missingPhotoReason?: string;
};

export type PaymentEvidence = {
  method: PaymentMethod;
  jpeg: Buffer | null;
  missingPhotoReason: string | null;
};

/**
 * What shows that a payment was made. Cash can be counted. For anything else
 * there is either a photo, or a reason why there is none.
 */
export function readEvidence({
  method,
  photo,
  missingPhotoReason,
}: PaymentEvidenceInput): PaymentEvidence {
  if (method === 'cash') {
    if (photo !== undefined || missingPhotoReason !== undefined) {
      throw badRequest('A cash payment has no photo');
    }

    return { method, jpeg: null, missingPhotoReason: null };
  }

  if ((photo === undefined) === (missingPhotoReason === undefined)) {
    throw badRequest('This needs either a photo or a reason for having none');
  }

  if (photo === undefined) {
    return {
      method,
      jpeg: null,
      missingPhotoReason: missingPhotoReason ?? null,
    };
  }

  const jpeg = readPhoto(photo);

  if (!jpeg) {
    throw badRequest("The photo isn't a JPEG picture, or it is too large");
  }

  return { method, jpeg, missingPhotoReason: null };
}
