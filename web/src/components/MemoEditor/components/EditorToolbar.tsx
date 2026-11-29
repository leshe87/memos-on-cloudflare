import type { FC } from "react";
import { Button } from "@/components/ui/button";
import { useInstance } from "@/contexts/InstanceContext";
import { useTranslate } from "@/utils/i18n";
import { validationService } from "../services";
import { useEditorContext } from "../state";
import InsertMenu from "../Toolbar/InsertMenu";
import VisibilitySelector from "../Toolbar/VisibilitySelector";
import type { EditorToolbarProps } from "../types";

export const EditorToolbar: FC<EditorToolbarProps> = ({ onSave, onCancel, memoName, onAudioRecorderClick, onInsertTag, onInsertTodo }) => {
  const t = useTranslate();
  const { state, actions, dispatch } = useEditorContext();
  const { memoRelatedSetting } = useInstance();
  const { valid } = validationService.canSave(state, { contentLengthLimit: memoRelatedSetting.contentLengthLimit });

  const isSaving = state.ui.isLoading.saving;

  const handleLocationChange = (location: typeof state.metadata.location) => {
    dispatch(actions.setMetadata({ location }));
  };

  const handleToggleFocusMode = () => {
    dispatch(actions.toggleFocusMode());
  };

  const handleVisibilityChange = (visibility: typeof state.metadata.visibility) => {
    dispatch(actions.setMetadata({ visibility }));
  };

  return (
    <div className="w-full flex flex-col gap-1 mb-2">
      {/* Row 1: insert icon row (tag, to-do, attachment, link, location, more). */}
      <div className="flex flex-row justify-start items-center">
        <InsertMenu
          isUploading={state.ui.isLoading.uploading}
          location={state.metadata.location}
          onLocationChange={handleLocationChange}
          onToggleFocusMode={handleToggleFocusMode}
          memoName={memoName}
          onAudioRecorderClick={onAudioRecorderClick}
          onInsertTag={onInsertTag}
          onInsertTodo={onInsertTodo}
        />
      </div>

      {/* Row 2: visibility on the left, cancel/save on the right. */}
      <div className="flex flex-row justify-between items-center">
        <div className="flex flex-row justify-start items-center">
          <VisibilitySelector value={state.metadata.visibility} onChange={handleVisibilityChange} />
        </div>

        <div className="flex flex-row justify-end items-center gap-2">
          {onCancel && (
            <Button variant="ghost" onClick={onCancel} disabled={isSaving}>
              {t("common.cancel")}
            </Button>
          )}

          <Button onClick={onSave} disabled={!valid || isSaving}>
            {isSaving ? t("editor.saving") : t("editor.save")}
          </Button>
        </div>
      </div>
    </div>
  );
};
