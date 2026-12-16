// Reference test specification for the Dirty Dozen Firestore rules cases
export const dirtyDozenCases = [
  'unauthenticated_read_denied',
  'cross_user_read_denied',
  'unverified_email_write_denied',
  'shadow_field_user_profile_denied',
  'identity_spoofing_owner_id_denied',
  'timestamp_backdating_denied',
  'invalid_document_id_denied',
  'oversized_title_or_summary_denied',
  'unbounded_tags_array_denied',
  'orphaned_archive_without_parent_denied',
  'immutable_field_mutation_denied',
  'invalid_obfuscation_enum_denied',
] as const;
