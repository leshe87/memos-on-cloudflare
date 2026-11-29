import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  type ContentAlign,
  EDITOR_HEIGHT_MAX,
  EDITOR_HEIGHT_MIN,
  EDITOR_WIDTH_MAX,
  EDITOR_WIDTH_MIN,
  type EditorPosition,
  MEMO_LIST_WIDTH_MAX,
  MEMO_LIST_WIDTH_MIN,
  SIDEBAR_GAP_MAX,
  SIDEBAR_GAP_MIN,
  SIDEBAR_OUTER_MARGIN_MAX,
  SIDEBAR_OUTER_MARGIN_MIN,
  SIDEBAR_WIDTH_MAX,
  SIDEBAR_WIDTH_MIN,
  type SidebarPosition,
  useLayout,
} from "@/contexts/LayoutContext";
import { useTranslate } from "@/utils/i18n";
import SettingGroup from "./SettingGroup";
import { SettingList, SettingListItem } from "./SettingList";
import SettingSection from "./SettingSection";

const LayoutSection = () => {
  const t = useTranslate();
  const { layout, updateLayout, resetLayout } = useLayout();

  return (
    <SettingSection title={t("setting.layout.label")} description={t("setting.layout.description")}>
      <SettingGroup title={t("setting.layout.sidebar-title")} description={t("setting.layout.sidebar-description")}>
        <SettingList>
          <SettingListItem label={t("setting.layout.sidebar-position")} description={t("setting.layout.sidebar-position-description")}>
            <Select value={layout.sidebarPosition} onValueChange={(value) => updateLayout({ sidebarPosition: value as SidebarPosition })}>
              <SelectTrigger className="min-w-fit">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="left">{t("setting.layout.sidebar-left")}</SelectItem>
                <SelectItem value="right">{t("setting.layout.sidebar-right")}</SelectItem>
              </SelectContent>
            </Select>
          </SettingListItem>

          <SettingListItem label={t("setting.layout.sidebar-width")} description={t("setting.layout.sidebar-width-description")}>
            <div className="flex items-center gap-3">
              <input
                type="range"
                min={SIDEBAR_WIDTH_MIN}
                max={SIDEBAR_WIDTH_MAX}
                step={8}
                value={layout.sidebarWidth}
                onChange={(event) => updateLayout({ sidebarWidth: Number(event.target.value) })}
                className="w-40 accent-primary sm:w-56"
                aria-label={t("setting.layout.sidebar-width")}
              />
              <span className="w-16 shrink-0 text-right text-sm text-muted-foreground">{layout.sidebarWidth} px</span>
            </div>
          </SettingListItem>

          <SettingListItem label={t("setting.layout.sidebar-gap")} description={t("setting.layout.sidebar-gap-description")}>
            <div className="flex items-center gap-3">
              <input
                type="range"
                min={SIDEBAR_GAP_MIN}
                max={SIDEBAR_GAP_MAX}
                step={4}
                value={layout.sidebarGap}
                onChange={(event) => updateLayout({ sidebarGap: Number(event.target.value) })}
                className="w-40 accent-primary sm:w-56"
                aria-label={t("setting.layout.sidebar-gap")}
              />
              <span className="w-16 shrink-0 text-right text-sm text-muted-foreground">{layout.sidebarGap} px</span>
            </div>
          </SettingListItem>

          <SettingListItem
            label={t("setting.layout.sidebar-outer-margin")}
            description={t("setting.layout.sidebar-outer-margin-description")}
          >
            <div className="flex items-center gap-3">
              <input
                type="range"
                min={SIDEBAR_OUTER_MARGIN_MIN}
                max={SIDEBAR_OUTER_MARGIN_MAX}
                step={4}
                value={layout.sidebarOuterMargin}
                onChange={(event) => updateLayout({ sidebarOuterMargin: Number(event.target.value) })}
                className="w-40 accent-primary sm:w-56"
                aria-label={t("setting.layout.sidebar-outer-margin")}
              />
              <span className="w-16 shrink-0 text-right text-sm text-muted-foreground">{layout.sidebarOuterMargin} px</span>
            </div>
          </SettingListItem>
        </SettingList>
      </SettingGroup>

      <SettingGroup title={t("setting.layout.editor-title")} description={t("setting.layout.editor-description")} showSeparator>
        <SettingList>
          <SettingListItem label={t("setting.layout.editor-position")} description={t("setting.layout.editor-position-description")}>
            <Select value={layout.editorPosition} onValueChange={(value) => updateLayout({ editorPosition: value as EditorPosition })}>
              <SelectTrigger className="min-w-fit">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="top">{t("setting.layout.editor-top")}</SelectItem>
                <SelectItem value="bottom">{t("setting.layout.editor-bottom")}</SelectItem>
              </SelectContent>
            </Select>
          </SettingListItem>

          <SettingListItem label={t("setting.layout.editor-width")} description={t("setting.layout.editor-width-description")}>
            <div className="flex items-center gap-3">
              <input
                type="range"
                min={EDITOR_WIDTH_MIN}
                max={EDITOR_WIDTH_MAX}
                step={8}
                value={layout.editorWidth}
                onChange={(event) => updateLayout({ editorWidth: Number(event.target.value) })}
                className="w-40 accent-primary sm:w-56"
                aria-label={t("setting.layout.editor-width")}
              />
              <span className="w-16 shrink-0 text-right text-sm text-muted-foreground">{layout.editorWidth} px</span>
            </div>
          </SettingListItem>

          <SettingListItem label={t("setting.layout.memo-list-width")} description={t("setting.layout.memo-list-width-description")}>
            <div className="flex items-center gap-3">
              <input
                type="range"
                min={MEMO_LIST_WIDTH_MIN}
                max={MEMO_LIST_WIDTH_MAX}
                step={8}
                value={layout.memoListWidth}
                onChange={(event) => updateLayout({ memoListWidth: Number(event.target.value) })}
                className="w-40 accent-primary sm:w-56"
                aria-label={t("setting.layout.memo-list-width")}
              />
              <span className="w-16 shrink-0 text-right text-sm text-muted-foreground">{layout.memoListWidth} px</span>
            </div>
          </SettingListItem>

          <SettingListItem label={t("setting.layout.content-align")} description={t("setting.layout.content-align-description")}>
            <Select value={layout.contentAlign} onValueChange={(value) => updateLayout({ contentAlign: value as ContentAlign })}>
              <SelectTrigger className="min-w-fit">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="sidebar">{t("setting.layout.content-align-sidebar")}</SelectItem>
                <SelectItem value="center">{t("setting.layout.content-align-center")}</SelectItem>
              </SelectContent>
            </Select>
          </SettingListItem>

          <SettingListItem label={t("setting.layout.editor-height")} description={t("setting.layout.editor-height-description")}>
            <div className="flex items-center gap-3">
              <input
                type="range"
                min={EDITOR_HEIGHT_MIN}
                max={EDITOR_HEIGHT_MAX}
                step={20}
                value={layout.editorHeight}
                onChange={(event) => updateLayout({ editorHeight: Number(event.target.value) })}
                className="w-40 accent-primary sm:w-56"
                aria-label={t("setting.layout.editor-height")}
              />
              <span className="w-16 shrink-0 text-right text-sm text-muted-foreground">{layout.editorHeight} px</span>
            </div>
          </SettingListItem>
        </SettingList>
      </SettingGroup>

      <div className="mt-4 flex justify-end">
        <Button variant="outline" size="sm" onClick={resetLayout}>
          {t("setting.layout.reset")}
        </Button>
      </div>
    </SettingSection>
  );
};

export default LayoutSection;
