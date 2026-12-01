/**
 * Rewrite command — full rewrite with user-chosen operation.
 */

import * as vscode from 'vscode';
import { getDocumentContext } from '../agents/documentAgent';
import { editAcademicText, EditingOperation } from '../agents/academicEditor';
import { validateOutput } from '../agents/validationAgent';
import { protectLatex } from '../latex/protection';
import { ProviderManager } from '../providers/providerManager';
import { showError, showInfo } from '../utils/logger';
import { showRevisionDiff } from './compare';

// This module is reserved for a future "smart rewrite" with combined operations.
// For now we re-export the individual commands. The architecture is ready
// for a combined multi-pass rewrite pipeline.
