import { LatLng } from "leaflet";
import { uniqBy } from "lodash-es";
import {
  HashIcon,
  ImageIcon,
  LinkIcon,
  LoaderIcon,
  MapPinIcon,
  Maximize2Icon,
  MicIcon,
  MoreHorizontalIcon,
  PaperclipIcon,
  SquareCheckIcon,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { toast } from "react-hot-toast";
import { useDebounce } from "react-use";
import { LinkMemoDialog, LocationDialog } from "@/components/MemoMetadata";
import { useReverseGeocoding } from "@/components/map";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useInstance } from "@/contexts/InstanceContext";
import type { MemoRelation } from "@/types/proto/api/v1/memo_service_pb";
import { useTranslate } from "@/utils/i18n";
import { useFileUpload, useLinkMemo, useLocation } from "../hooks";
import { useEditorContext } from "../state";
import type { InsertMenuProps } from "../types";
import type { LocalFile } from "../types/attachment";

const InsertMenu = (props: InsertMenuProps) => {
  const t = useTranslate();
  const { state, actions, dispatch } = useEditorContext();
  const { storageSetting } = useInstance();
  const { location: initialLocation, onLocationChange, onToggleFocusMode, isUploading: isUploadingProp } = props;

  const [linkDialogOpen, setLinkDialogOpen] = useState(false);
  const [locationDialogOpen, setLocationDialogOpen] = useState(false);

  const maxUploadSizeMiB = useMemo(() => {
    const value = Number(storageSetting.uploadSizeLimitMb || 0);
    return value > 0 ? value : 100;
  }, [storageSetting.uploadSizeLimitMb]);
  const maxUploadSizeBytes = useMemo(() => maxUploadSizeMiB * 1024 * 1024, [maxUploadSizeMiB]);

  const { fileInputRef, selectingFlag, handleFileInputChange, handleUploadClick } = useFileUpload({
    onFilesSelected: (newFiles: LocalFile[]) => {
      newFiles.forEach((file) => dispatch(actions.addLocalFile(file)));
    },
    maxFileSizeBytes: maxUploadSizeBytes,
    onFileRejected: () => {
      toast.error(t("message.maximum-upload-size-is", { size: maxUploadSizeMiB }));
    },
  });

  const linkMemo = useLinkMemo({
    isOpen: linkDialogOpen,
    currentMemoName: props.memoName,
    existingRelations: state.metadata.relations,
    onAddRelation: (relation: MemoRelation) => {
      dispatch(actions.setMetadata({ relations: uniqBy([...state.metadata.relations, relation], (r) => r.relatedMemo?.name) }));
      setLinkDialogOpen(false);
    },
  });

  const location = useLocation(props.location);
  const {
    state: locationState,
    locationInitialized,
    handlePositionChange: handleLocationPositionChange,
    getLocation,
    reset: locationReset,
    updateCoordinate,
    setPlaceholder,
  } = location;

  const [debouncedPosition, setDebouncedPosition] = useState<LatLng | undefined>(undefined);

  useDebounce(
    () => {
      setDebouncedPosition(locationState.position);
    },
    1000,
    [locationState.position],
  );

  const { data: displayName } = useReverseGeocoding(debouncedPosition?.lat, debouncedPosition?.lng);

  useEffect(() => {
    if (displayName) {
      setPlaceholder(displayName);
    }
  }, [displayName, setPlaceholder]);

  const isUploading = selectingFlag || isUploadingProp;

  const handleOpenLinkDialog = useCallback(() => {
    setLinkDialogOpen(true);
  }, []);

  const handleLocationClick = useCallback(() => {
    setLocationDialogOpen(true);
    if (!initialLocation && !locationInitialized) {
      if (navigator.geolocation) {
        navigator.geolocation.getCurrentPosition(
          (position) => {
            handleLocationPositionChange(new LatLng(position.coords.latitude, position.coords.longitude));
          },
          (error) => {
            console.error("Geolocation error:", error);
          },
        );
      }
    }
  }, [initialLocation, locationInitialized, handleLocationPositionChange]);

  const handleLocationConfirm = useCallback(() => {
    const newLocation = getLocation();
    if (newLocation) {
      onLocationChange(newLocation);
      setLocationDialogOpen(false);
    }
  }, [getLocation, onLocationChange]);

  const handleLocationCancel = useCallback(() => {
    locationReset();
    setLocationDialogOpen(false);
  }, [locationReset]);

  const handleMediaUploadClick = useCallback(() => {
    handleUploadClick("image/*,video/*");
  }, [handleUploadClick]);

  const handleFileUploadClick = useCallback(() => {
    handleUploadClick();
  }, [handleUploadClick]);

  return (
    <>
      {/* Icon row, old-Memos style: tag, to-do, attachment, link, location, more. */}
      <div className="flex flex-row justify-start items-center">
        <Button variant="ghost" size="icon" title={t("editor.insert-menu.add-tag")} onClick={() => props.onInsertTag?.()}>
          <HashIcon className="w-4 h-4" />
        </Button>
        <Button variant="ghost" size="icon" title={t("editor.insert-menu.add-todo")} onClick={() => props.onInsertTodo?.()}>
          <SquareCheckIcon className="w-4 h-4" />
        </Button>
        <Button
          variant="ghost"
          size="icon"
          title={t("editor.insert-menu.upload-file")}
          onClick={handleFileUploadClick}
          disabled={isUploading}
        >
          {isUploading ? <LoaderIcon className="w-4 h-4 animate-spin" /> : <PaperclipIcon className="w-4 h-4" />}
        </Button>
        <Button variant="ghost" size="icon" title={t("editor.insert-menu.link-memo")} onClick={handleOpenLinkDialog}>
          <LinkIcon className="w-4 h-4" />
        </Button>
        <Button
          variant="ghost"
          size="icon"
          title={t("editor.insert-menu.add-location")}
          onClick={handleLocationClick}
          className={initialLocation ? "text-primary" : undefined}
        >
          <MapPinIcon className="w-4 h-4" />
        </Button>
        <DropdownMenu modal={false}>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="icon" title={t("common.more")}>
              <MoreHorizontalIcon className="w-4 h-4" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start">
            <DropdownMenuItem onClick={handleMediaUploadClick}>
              <ImageIcon className="w-4 h-4" />
              {t("attachment-library.tabs.media")}
            </DropdownMenuItem>
            <DropdownMenuItem onClick={() => props.onAudioRecorderClick?.()}>
              <MicIcon className="w-4 h-4" />
              {t("editor.audio-recorder.trigger")}
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem onClick={() => onToggleFocusMode?.()}>
              <Maximize2Icon className="w-4 h-4" />
              {t("editor.focus-mode")}
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      {/* Hidden file input */}
      <input
        className="hidden"
        ref={fileInputRef}
        disabled={isUploading}
        onChange={handleFileInputChange}
        type="file"
        multiple={true}
        accept="*"
      />

      <LinkMemoDialog
        open={linkDialogOpen}
        onOpenChange={setLinkDialogOpen}
        searchText={linkMemo.searchText}
        onSearchChange={linkMemo.setSearchText}
        filteredMemos={linkMemo.filteredMemos}
        isFetching={linkMemo.isFetching}
        onSelectMemo={linkMemo.addMemoRelation}
        isAlreadyLinked={linkMemo.isAlreadyLinked}
      />

      <LocationDialog
        open={locationDialogOpen}
        onOpenChange={setLocationDialogOpen}
        state={locationState}
        onPositionChange={handleLocationPositionChange}
        onUpdateCoordinate={updateCoordinate}
        onPlaceholderChange={setPlaceholder}
        onCancel={handleLocationCancel}
        onConfirm={handleLocationConfirm}
      />
    </>
  );
};

export default InsertMenu;
