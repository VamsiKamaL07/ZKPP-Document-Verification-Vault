import { NextFunction, Request, Response } from 'express';
import {
  createApprovalRequest,
  getApprovalRequest,
  listApprovalRequests,
  submitApprovalDecision
} from '../services/approvalService';

export async function createApprovalRequestHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const approvalRequest = await createApprovalRequest({
      actionType: req.body.actionType,
      targetResourceType: req.body.targetResourceType,
      targetResourceId: req.body.targetResourceId,
      proposedChanges: req.body.proposedChanges ?? {},
      requestedBy: req.user!.userId,
      requesterRole: req.user!.role,
      requiredApprovals: req.body.requiredApprovals,
      authorizedApprovers: req.body.authorizedApprovers
    });

    res.status(201).json({
      success: true,
      data: { approvalRequest }
    });
  } catch (error) {
    next(error);
  }
}

export async function submitApprovalDecisionHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const approvalRequest = await submitApprovalDecision({
      requestId: String(req.params.requestId),
      approver: req.user!,
      decision: req.body.decision,
      comment: req.body.comment
    });

    res.status(200).json({
      success: true,
      data: { approvalRequest }
    });
  } catch (error) {
    next(error);
  }
}

export async function listApprovalRequestsHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const status = typeof req.query.status === 'string' ? req.query.status : undefined;
    const limit = req.query.limit ? Number(req.query.limit) : undefined;
    const requests = await listApprovalRequests({ status, limit });

    res.status(200).json({
      success: true,
      data: { requests }
    });
  } catch (error) {
    next(error);
  }
}

export async function getApprovalRequestHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const approvalRequest = await getApprovalRequest(String(req.params.requestId));
    res.status(200).json({
      success: true,
      data: { approvalRequest }
    });
  } catch (error) {
    next(error);
  }
}
