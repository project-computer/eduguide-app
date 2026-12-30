/**
 * GraphQL adapter for the student's certificates (achievements).
 *
 * Mirrors the web client's `GET_MY_CERTIFICATES` document from
 * `features/achievement/api/achievement.queries.ts`.
 */

import { z } from 'zod';

import { parsePayload } from '@/features/learning/api/payload';
import type { GraphQLClient } from '@/features/lms/graphql';

export type Certificate = {
  id: string;
  courseId: string;
  courseName: string;
  userName: string;
  verificationCode: string;
  issuedAt: string;
};

export const GET_MY_CERTIFICATES = `
  query GetMyCertificates {
    myCertificates {
      id
      courseId
      courseName
      userName
      verificationCode
      issuedAt
    }
  }
`;

const certificatePayloadSchema = z.object({
  id: z.string().min(1),
  courseId: z.string().min(1),
  courseName: z.string().min(1),
  userName: z.string().nullish(),
  verificationCode: z.string().min(1),
  issuedAt: z.string().min(1),
});

export const myCertificatesPayloadSchema = z.object({
  myCertificates: z.array(certificatePayloadSchema),
});

export type CertificatesApi = {
  fetchMyCertificates: (token: string) => Promise<Certificate[]>;
};

const toCertificate = (
  payload: z.infer<typeof certificatePayloadSchema>,
): Certificate => ({
  id: payload.id,
  courseId: payload.courseId,
  courseName: payload.courseName,
  userName: payload.userName ?? '',
  verificationCode: payload.verificationCode,
  issuedAt: payload.issuedAt,
});

export const createCertificatesApi = (client: GraphQLClient): CertificatesApi => {
  const fetchMyCertificates = async (token: string): Promise<Certificate[]> => {
    const payload = parsePayload(
      myCertificatesPayloadSchema,
      await client.request(GET_MY_CERTIFICATES, {}, token),
    );
    return payload.myCertificates.map(toCertificate);
  };

  return { fetchMyCertificates };
};
