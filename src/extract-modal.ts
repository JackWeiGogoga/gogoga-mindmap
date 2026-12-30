import { App, Modal, Setting } from "obsidian";
import {
  type ExtractOriginalAction,
  formatExtractTargetPath,
  resolveUniqueFileName,
  validateExtractFileName,
} from "./extract-branch";
import { t } from "./i18n";

export interface ExtractModalResult {
  fileName: string;
  action: ExtractOriginalAction;
  openAfter: boolean;
}

export interface ExtractModalOptions {
  suggestedName: string;
  folderPath: string;
  exists: (basename: string) => boolean;
  defaultOpenAfter?: boolean;
  onSubmit: (result: ExtractModalResult | null) => void;
}

/** 拆分为新脑图的轻量原生弹窗（支持 Enter 确认、Escape 取消、重名提示与顺延） */
export class ExtractBranchModal extends Modal {
  private submitted = false;
  private action: ExtractOriginalAction = "replace";
  private openAfter: boolean;
  private initialName: string;
  private initialAutoNumbered: boolean;
  private userEdited = false;
  private inputEl!: HTMLInputElement;
  private pathValueEl!: HTMLElement;
  private hintEl!: HTMLElement;
  private confirmBtn!: HTMLButtonElement;
  private cancelBtn!: HTMLButtonElement;
  private optionEls: { action: ExtractOriginalAction; label: HTMLLabelElement; radio: HTMLInputElement }[] = [];
  private onKeyDown: ((ev: KeyboardEvent) => void) | null = null;

  constructor(
    app: App,
    private opts: ExtractModalOptions,
  ) {
    super(app);
    this.openAfter = opts.defaultOpenAfter ?? true;
    this.initialName = resolveUniqueFileName(opts.suggestedName, opts.exists);
    this.initialAutoNumbered = this.initialName !== opts.suggestedName;
  }

  onOpen(): void {
    this.modalEl.addClass("mm-extract-modal");
    this.setTitle(t("extract.modalTitle"));

    const body = this.contentEl.createDiv({ cls: "mm-extract-body" });

    new Setting(body)
      .setName(t("extract.fileName"))
      .addText((text) => {
        this.inputEl = text.inputEl;
        this.inputEl.addClass("mm-extract-name-input");
        text
          .setPlaceholder(t("extract.fileNamePlaceholder"))
          .setValue(this.initialName)
          .onChange(() => {
            this.userEdited = true;
            this.refreshState();
          });
      });

    const pathWrap = body.createDiv({ cls: "mm-extract-path-wrap" });
    const pathRow = pathWrap.createDiv({ cls: "mm-extract-path-row" });
    pathRow.createSpan({ cls: "mm-extract-path-label", text: t("extract.location") });
    this.pathValueEl = pathRow.createSpan({ cls: "mm-extract-path-value" });
    this.hintEl = pathWrap.createDiv({ cls: "mm-extract-hint is-hidden" });

    body.createDiv({ cls: "mm-extract-section-label", text: t("extract.originalAction") });
    const optionsEl = body.createDiv({ cls: "mm-extract-options" });
    const choices: { action: ExtractOriginalAction; title: string; desc: string }[] = [
      { action: "replace", title: t("extract.action.replace"), desc: t("extract.action.replaceDesc") },
      { action: "delete", title: t("extract.action.delete"), desc: t("extract.action.deleteDesc") },
      { action: "keep", title: t("extract.action.keep"), desc: t("extract.action.keepDesc") },
    ];
    this.optionEls = choices.map((c) => {
      const label = optionsEl.createEl("label", { cls: "mm-extract-option" });
      label.dataset.action = c.action;
      const radio = label.createEl("input", { cls: "mm-extract-radio", type: "radio" });
      radio.name = "mm-extract-action";
      radio.value = c.action;
      radio.checked = c.action === this.action;
      radio.addEventListener("change", () => {
        if (!radio.checked) return;
        this.action = c.action;
        this.syncOptionSelection();
      });
      const textWrap = label.createDiv({ cls: "mm-extract-option-body" });
      textWrap.createDiv({ cls: "mm-extract-option-title", text: c.title });
      textWrap.createDiv({ cls: "mm-extract-option-desc", text: c.desc });
      return { action: c.action, label, radio };
    });
    this.syncOptionSelection();

    new Setting(body)
      .setName(t("extract.openAfter"))
      .addToggle((toggle) => {
        toggle.setValue(this.openAfter).onChange((v) => {
          this.openAfter = v;
        });
      });

    const footer = this.contentEl.createDiv({ cls: "modal-button-container" });
    this.cancelBtn = footer.createEl("button", { text: t("customTheme.cancel") });
    this.cancelBtn.addEventListener("click", () => this.close());
    this.confirmBtn = footer.createEl("button", { text: t("extract.confirm"), cls: "mod-cta mm-extract-confirm" });
    this.confirmBtn.addEventListener("click", () => this.submit());

    this.onKeyDown = (ev: KeyboardEvent) => {
      if (ev.isComposing || ev.key !== "Enter") return;
      if (ev.target === this.cancelBtn) return;
      ev.preventDefault();
      this.submit();
    };
    this.modalEl.addEventListener("keydown", this.onKeyDown);

    this.refreshState();
    this.inputEl.focus();
    this.inputEl.select();
  }

  private syncOptionSelection(): void {
    for (const item of this.optionEls) {
      item.label.toggleClass("is-selected", item.action === this.action);
      item.radio.checked = item.action === this.action;
    }
  }

  private refreshState(): void {
    const valid = validateExtractFileName(this.inputEl.value);
    if (!valid.ok) {
      this.pathValueEl.setText(formatExtractTargetPath(this.opts.folderPath, "—"));
      this.hintEl.setText(t(valid.reason === "empty" ? "extract.errEmpty" : "extract.errInvalidChars"));
      this.hintEl.removeClass("is-hidden", "is-warn");
      this.hintEl.addClass("is-error");
      this.confirmBtn.disabled = true;
      return;
    }

    const resolved = resolveUniqueFileName(valid.name, this.opts.exists);
    this.pathValueEl.setText(formatExtractTargetPath(this.opts.folderPath, resolved));
    this.confirmBtn.disabled = false;

    if (this.opts.exists(valid.name)) {
      this.hintEl.setText(t("extract.warnWillNumber", { name: valid.name, resolved }));
      this.hintEl.removeClass("is-hidden", "is-error");
      this.hintEl.addClass("is-warn");
    } else if (this.initialAutoNumbered && valid.name === this.initialName && !this.userEdited) {
      this.hintEl.setText(t("extract.warnAutoNumbered", { original: this.opts.suggestedName }));
      this.hintEl.removeClass("is-hidden", "is-error");
      this.hintEl.addClass("is-warn");
    } else {
      this.hintEl.setText("");
      this.hintEl.removeClass("is-warn", "is-error");
      this.hintEl.addClass("is-hidden");
    }
  }

  private submit(): void {
    if (this.submitted) return;
    const valid = validateExtractFileName(this.inputEl.value);
    if (!valid.ok) {
      this.refreshState();
      this.inputEl.focus();
      return;
    }
    const fileName = resolveUniqueFileName(valid.name, this.opts.exists);
    this.submitted = true;
    this.close();
    this.opts.onSubmit({ fileName, action: this.action, openAfter: this.openAfter });
  }

  onClose(): void {
    if (this.onKeyDown) {
      this.modalEl.removeEventListener("keydown", this.onKeyDown);
      this.onKeyDown = null;
    }
    this.contentEl.empty();
    if (!this.submitted) this.opts.onSubmit(null);
  }
}
