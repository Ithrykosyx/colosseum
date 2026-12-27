'use client';

import { useEffect } from 'react';
import { serveKeyVault } from '@colosseum/core/keyVault';

export default function KeyVaultPage() {
  useEffect(serveKeyVault, []);
  return null;
}
