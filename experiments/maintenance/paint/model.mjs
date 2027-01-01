export function claimsFor(facts) {
  const claim = (id, atoms, when, ensure) => ({ id, atoms, when, ensure });
  const guards = ['active', 'replacing', 'sameGesture', 'sameSnapshot'];
  const live = ['and', '$active', ['not', '$replacing']];
  const inhibit = ['not', '@mayEnterWrite'];
  const result = [
    claim('superseded-encode-blocked', guards, ['and', live, ['not', '$sameSnapshot']], inhibit),
    claim('gesture-change-blocked', guards, ['and', live, '$sameSnapshot', ['not', '$sameGesture']], inhibit),
    claim('stop-before-write-blocked', guards, ['not', '$active'], inhibit),
    claim('replace-before-write-blocked', guards, '$replacing', inhibit),
    claim('plan-only-key-difference', ['dirty', 'sameDocument', 'sameVersion', 'samePlan', 'sameSelected'],
      ['and', '$dirty', '$sameDocument', '$sameVersion', '$sameSelected', ['not', '$samePlan']], ['not', '@revisionKeysEqual']),
    claim('replace-awaits-existing-write', ['inflight'], '$inflight', '@replaceAwaitsInflightBeforeClear'),
    claim('flush-joins-existing-write', ['inflight'], '$inflight', '@flushJoinsInflight'),
    claim('stop-does-not-cancel-backend', [], true, '@stopOwnsNoBackendCancel'),
    claim('error-does-not-advance-has-draft', ['backendError'], '$backendError', '@errorDoesNotAdvanceHasDraft'),
  ];
  if (Object.hasOwn(facts, 'ticketFailureRequestsCancel')) {
    result.push(claim('ticket-error-requests-cancel', ['ticketError'], '$ticketError', '@ticketFailureRequestsCancel'));
  }
  if (Object.hasOwn(facts, 'forwardsNativeSources')) {
    result.push(claim('native-range-forwarding-available', ['knownNativeRange'], '$knownNativeRange', '@forwardsNativeSources'));
  }
  if (Object.hasOwn(facts, 'headBeforeLegacyCleanup')) {
    result.push(claim('legacy-cleanup-error-precludes-head', ['firstDraft', 'legacyCleanupError'],
      ['and', '$firstDraft', '$legacyCleanupError'], ['not', '@headBeforeLegacyCleanup']));
  }
  return result;
}
