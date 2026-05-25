/**
 * 沉浸式业务调度引擎 — 类型定义
 * Immersive Business Engine type contracts
 */
function normalizeToken(value) {
    return String(value || '').trim().toUpperCase();
}
export function normalizeEngineCaseType(value) {
    const token = normalizeToken(value);
    if (token === 'SINGLE_MATTER')
        return 'MATTER_PROCESS';
    if (token === 'FULL_PROCESS' || token === 'STAGE_PROCESS' || token === 'MATTER_PROCESS') {
        return token;
    }
    return '';
}
export function getEngineAgencyStage(config) {
    const normalized = normalizeToken(config.agencyStage || config.processEntryStage);
    return normalized || undefined;
}
export function getEngineAgencyMatter(config) {
    const firstSelected = Array.isArray(config.mainItemCodes) && config.mainItemCodes.length > 0
        ? config.mainItemCodes[0]
        : config.agencyMatter || config.mainItemCode || (config.subItemCodes || [])[0];
    const normalized = normalizeToken(firstSelected);
    return normalized || undefined;
}
export function resolveEngineAgencyScope(config) {
    const explicitScope = normalizeEngineCaseType(config.caseType);
    const baseStatus = normalizeToken(config.baseStatus);
    const agencyStage = getEngineAgencyStage(config);
    const agencyMatter = getEngineAgencyMatter(config);
    if (explicitScope === 'FULL_PROCESS' && !baseStatus) {
        if (agencyStage)
            return 'STAGE_PROCESS';
        if (agencyMatter)
            return 'MATTER_PROCESS';
    }
    if (explicitScope)
        return explicitScope;
    if (baseStatus)
        return 'FULL_PROCESS';
    if (agencyStage)
        return 'STAGE_PROCESS';
    if (agencyMatter)
        return 'MATTER_PROCESS';
    return '';
}
const MAIN_STATUS_TO_ENTRY_STAGE = {
    PRE_PROCEDURE_NOT_STARTED: 'PRE_PROCEDURE_NOT_STARTED_ENTRY',
    PRE_EXECUTION: 'PRE_EXECUTION_ENTRY',
    FIRST_ENFORCEMENT: 'FIRST_ENFORCEMENT_ENTRY',
};
const MAIN_STATUS_TO_STAGE_CODE = {
    PRE_PROCEDURE_NOT_STARTED: 'PRE_LIT_PREP',
    PRE_EXECUTION: 'PRE_EXEC_REVIEW',
    FIRST_ENFORCEMENT: 'FIRST_EXEC',
};
function resolveTrackCodeForNode(node) {
    switch (node) {
        case 'PRE_EXECUTION_READY':
            return 'EXECUTION_PREP';
        case 'EXECUTION_ACTIVE':
            return 'EXECUTION';
        case 'SPECIAL_SERVICE_ACTIVE':
            return 'SPECIAL_SERVICE';
        case 'FRONTEND_ACTIVE':
        default:
            return 'FRONTEND';
    }
}
function resolveExecutionProcedureStatusForNode(node, explicitStatus) {
    const normalized = normalizeToken(explicitStatus);
    if (normalized === 'READY_TO_APPLY' || normalized === 'ACTIVE_FIRST' || normalized === 'SPECIAL_SERVICE') {
        return normalized;
    }
    switch (node) {
        case 'PRE_EXECUTION_READY':
            return 'READY_TO_APPLY';
        case 'EXECUTION_ACTIVE':
            return 'ACTIVE_FIRST';
        case 'SPECIAL_SERVICE_ACTIVE':
            return 'SPECIAL_SERVICE';
        default:
            return undefined;
    }
}
function deriveMatterCaseCategory(agencyMatterFamily) {
    const normalized = normalizeToken(agencyMatterFamily || undefined);
    if (normalized === 'EXECUTION')
        return 'EXECUTION';
    if (normalized === 'ARBITRATION')
        return 'ARBITRATION_EXECUTION';
    if (normalized === 'NON_LITIGATION' || normalized === 'NONLITIGATION' || normalized === 'NON_LIT' || normalized === 'NONLIT') {
        return 'NON_LITIGATION_EXECUTION';
    }
    return 'LITIGATION_EXECUTION';
}
export function mapCurrentProcedureNodeToLegacyCompat(input) {
    const agencyScope = normalizeEngineCaseType(input.agencyScope);
    const currentProcedureNode = normalizeToken(input.currentProcedureNode);
    const resolvedTrackCode = resolveTrackCodeForNode(currentProcedureNode);
    const executionProcedureStatus = resolveExecutionProcedureStatusForNode(currentProcedureNode, input.executionProcedureStatus);
    const base = {
        currentTrackCode: resolvedTrackCode,
        executionProcedureStatus,
        baseStatus: undefined,
        agencyStage: undefined,
        caseCategory: 'LITIGATION_EXECUTION',
        mainStatusCode: 'PRE_PROCEDURE_NOT_STARTED',
        lawyerEntryStageCode: MAIN_STATUS_TO_ENTRY_STAGE.PRE_PROCEDURE_NOT_STARTED,
        stageCode: MAIN_STATUS_TO_STAGE_CODE.PRE_PROCEDURE_NOT_STARTED,
        shouldRequireLegalBasis: false,
        allowExecutionCourt: false,
        allowExecutionCaseNo: false,
        recommendPrimaryProceeding: false,
        recommendedProceedingFamily: null,
    };
    if (currentProcedureNode === 'PRE_EXECUTION_READY') {
        return {
            ...base,
            baseStatus: agencyScope === 'FULL_PROCESS' ? 'HAS_ENFORCEMENT_BASIS' : undefined,
            agencyStage: agencyScope === 'STAGE_PROCESS' ? 'PRE_EXECUTION' : undefined,
            caseCategory: 'EXECUTION',
            mainStatusCode: 'PRE_EXECUTION',
            lawyerEntryStageCode: MAIN_STATUS_TO_ENTRY_STAGE.PRE_EXECUTION,
            stageCode: MAIN_STATUS_TO_STAGE_CODE.PRE_EXECUTION,
            shouldRequireLegalBasis: true,
        };
    }
    if (currentProcedureNode === 'EXECUTION_ACTIVE') {
        return {
            ...base,
            currentTrackCode: 'EXECUTION',
            executionProcedureStatus: executionProcedureStatus || 'ACTIVE_FIRST',
            baseStatus: agencyScope === 'FULL_PROCESS' ? 'HAS_ENFORCEMENT_BASIS' : undefined,
            agencyStage: agencyScope === 'STAGE_PROCESS' ? 'FIRST_ENFORCEMENT' : undefined,
            caseCategory: 'EXECUTION',
            mainStatusCode: 'FIRST_ENFORCEMENT',
            lawyerEntryStageCode: MAIN_STATUS_TO_ENTRY_STAGE.FIRST_ENFORCEMENT,
            stageCode: MAIN_STATUS_TO_STAGE_CODE.FIRST_ENFORCEMENT,
            shouldRequireLegalBasis: true,
            allowExecutionCourt: true,
            allowExecutionCaseNo: true,
            recommendPrimaryProceeding: true,
            recommendedProceedingFamily: 'EXECUTION',
        };
    }
    if (currentProcedureNode === 'SPECIAL_SERVICE_ACTIVE') {
        return {
            ...base,
            currentTrackCode: 'SPECIAL_SERVICE',
            executionProcedureStatus: executionProcedureStatus || 'SPECIAL_SERVICE',
            caseCategory: deriveMatterCaseCategory(input.agencyMatterFamily || input.agencyMatter || null),
        };
    }
    return {
        ...base,
        baseStatus: agencyScope === 'FULL_PROCESS' ? 'NO_ENFORCEMENT_BASIS' : undefined,
        agencyStage: agencyScope === 'STAGE_PROCESS' ? 'PRE_PROCEDURE_NOT_STARTED' : undefined,
        caseCategory: 'LITIGATION_EXECUTION',
    };
}
