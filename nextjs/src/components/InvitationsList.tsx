"use client";

import React from "react";
import { Button } from "@/components/ui/button";
import { Trash2, X } from "lucide-react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { useTranslation } from "react-i18next";

type InvitationItem = {
  id: string;
  email: string;
  createdAt: string | null;
  acceptedAt?: string | null;
};

type InvitationsListProps = {
  items: InvitationItem[];
  emptyLabel: string;
  onCancel?: (invitationId: string) => Promise<void>;
  onRemoveAccess?: (invitationId: string) => Promise<void>;
  cancelLoading?: string | null;
  removeLoading?: string | null;
};

export function InvitationsList({
  items,
  emptyLabel,
  onCancel,
  onRemoveAccess,
  cancelLoading,
  removeLoading,
}: InvitationsListProps) {
  const { t } = useTranslation();
  const [confirmDialogOpen, setConfirmDialogOpen] = React.useState(false);
  const [actionType, setActionType] = React.useState<"cancel" | "remove" | null>(null);
  const [selectedInvitation, setSelectedInvitation] = React.useState<InvitationItem | null>(null);

  const handleCancelClick = (item: InvitationItem) => {
    setSelectedInvitation(item);
    setActionType("cancel");
    setConfirmDialogOpen(true);
  };

  const handleRemoveClick = (item: InvitationItem) => {
    setSelectedInvitation(item);
    setActionType("remove");
    setConfirmDialogOpen(true);
  };

  const handleConfirm = async () => {
    if (!selectedInvitation) return;

    if (actionType === "cancel" && onCancel) {
      await onCancel(selectedInvitation.id);
    } else if (actionType === "remove" && onRemoveAccess) {
      await onRemoveAccess(selectedInvitation.id);
    }

    setConfirmDialogOpen(false);
    setSelectedInvitation(null);
    setActionType(null);
  };

  if (items.length === 0) {
    return (
      <div className="pt-0">
        <div className="text-sm text-gray-500">{emptyLabel}</div>
      </div>
    );
  }

  const hasActions = onCancel || onRemoveAccess;

  return (
    <>
      <div className="pt-0">
        <div className="rounded-lg border border-gray-200 overflow-hidden">
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-gray-50 border-b border-gray-200">
                <th className="text-left py-3 px-4 text-xs font-semibold text-gray-700 uppercase tracking-wider">
                  {t("app.email")}
                </th>
                <th className="text-left py-3 px-4 text-xs font-semibold text-gray-700 uppercase tracking-wider">
                  {t("app.invitedAt")}
                </th>
                <th className="text-left py-3 px-4 text-xs font-semibold text-gray-700 uppercase tracking-wider">
                  {t("app.status")}
                </th>
                {hasActions && (
                  <th className="text-left py-3 px-4 text-xs font-semibold text-gray-700 uppercase tracking-wider">
                    {t("app.actions")}
                  </th>
                )}
              </tr>
            </thead>
            <tbody className="bg-white divide-y divide-gray-200">
              {items.map((item, index) => {
                const isPending = !item.acceptedAt;
                const isCancelLoading = cancelLoading === item.id;
                const isRemoveLoading = removeLoading === item.id;
                const isLoading = isCancelLoading || isRemoveLoading;

                return (
                  <tr
                    key={item.id}
                    className={index % 2 === 0 ? "bg-white" : "bg-gray-50/50"}
                  >
                    <td className="py-3 px-4 whitespace-nowrap">
                      <div className="text-sm text-gray-900">{item.email}</div>
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <div className="text-sm text-gray-600">
                        {item.createdAt
                          ? new Date(item.createdAt).toLocaleDateString()
                          : "-"}
                      </div>
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <span
                        className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium ${
                          item.acceptedAt
                            ? "bg-green-50 text-green-700"
                            : "bg-yellow-50 text-yellow-700"
                        }`}
                      >
                        {item.acceptedAt ? t("app.accepted") : t("app.pending")}
                      </span>
                    </td>
                    {hasActions && (
                      <td className="py-3 px-4 whitespace-nowrap">
                        <div className="flex items-center gap-2">
                          {isPending && onCancel && (
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => handleCancelClick(item)}
                              disabled={isLoading}
                              className="h-8 w-8 p-0 text-orange-600 hover:text-orange-700 hover:bg-orange-50"
                              title={t("app.cancelInvitation")}
                            >
                              {isCancelLoading ? (
                                <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-orange-600" />
                              ) : (
                                <X className="h-4 w-4" />
                              )}
                            </Button>
                          )}
                          {!isPending && onRemoveAccess && (
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => handleRemoveClick(item)}
                              disabled={isLoading}
                              className="h-8 w-8 p-0 text-red-600 hover:text-red-700 hover:bg-red-50"
                              title={t("app.removeAccess")}
                            >
                              {isRemoveLoading ? (
                                <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-red-600" />
                              ) : (
                                <Trash2 className="h-4 w-4" />
                              )}
                            </Button>
                          )}
                        </div>
                      </td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      <AlertDialog open={confirmDialogOpen} onOpenChange={setConfirmDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {actionType === "cancel" ? t("app.cancelInvitation") : t("app.removeAccess")}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {actionType === "cancel" ? (
                <>
                  {t("app.areYouSureYouWantToCancelTheInvitationFor")}
                  <span className="font-semibold">{selectedInvitation?.email}</span>?
                  {t("app.thisWillPreventThemFromAcceptingTheInvitation")}
                </>
              ) : (
                <>
                  {t("app.areYouSureYouWantToRemoveAccessFor")}
                  <span className="font-semibold">{selectedInvitation?.email}</span>?
                  {t("app.theyWillImmediatelyLoseAccessToThisApplication")}
                </>
              )}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel
              onClick={() => {
                setConfirmDialogOpen(false);
                setSelectedInvitation(null);
                setActionType(null);
              }}
            >
              {t("app.cancel")}
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={handleConfirm}
              className={
                actionType === "cancel"
                  ? "bg-orange-600 hover:bg-orange-700"
                  : "bg-destructive text-destructive-foreground hover:bg-destructive/90"
              }
            >
              {actionType === "cancel" ? t("app.cancelInvitation") : t("app.removeAccess")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
