"use client";

// The operator's forms of the help and the blog (parity SP-028, SP-029; D13): an article (its title, its address made
// from the title until the operator types one, the description with its count, the text in Markdown with how it will
// look, the category of a help article, the author and the tags of a post) and a category of the help (its name and
// address). Each refusal is said at its field and what was typed stays; a published article keeps its address. The
// words, the categories and the server's act come from the page: this island carries no catalog.
import { useState } from "react";
import { Button } from "../../../ui/button.tsx";
import { cn } from "../../../ui/cn.ts";
import { Field } from "../../../ui/field.tsx";
import { useKeptForm } from "../../../ui/kept-form.ts";
import { Notice } from "../../../ui/notice.tsx";
import { Prose } from "../../../ui/prose.tsx";
import { SelectField } from "../../../ui/select-field.tsx";
import { TextAreaField } from "../../../ui/text-area-field.tsx";
import { ARTICLE_LIMITS, articleSlug, type ArticleKind } from "../articles.ts";

export interface ArticleFormState {
  code: string | null;
  outcome: "saved" | "published" | "unchanged" | null;
}

export interface ArticleFormValues {
  id: string | null;
  kind: ArticleKind;
  slug: string;
  title: string;
  description: string;
  body: string;
  group: string;
  author: string;
  /** The tags in one line, separated by commas. */
  tags: string;
  published: boolean;
}

export interface ArticleFormWords {
  title: string;
  slug: string;
  /** With {path}: where the article answers. */
  slugHint: string;
  slugLocked: string;
  description: string;
  /** With {count} and {max}. */
  descriptionHint: string;
  body: string;
  bodyHint: string;
  write: string;
  preview: string;
  previewEmpty: string;
  group: string;
  groupPlaceholder: string;
  author: string;
  authorHint: string;
  tags: string;
  tagsHint: string;
  save: string;
  saveAndPublish: string;
  saving: string;
  outcomes: Record<"saved" | "published" | "unchanged", string>;
  failed: string;
  errors: Record<string, string>;
}

const FIELD_OF: Record<string, string> = {
  article_title_invalid: "title",
  article_slug_invalid: "slug",
  article_slug_taken: "slug",
  article_slug_locked: "slug",
  article_description_invalid: "description",
  article_body_invalid: "body",
  article_body_empty: "body",
  article_group_required: "group",
  article_group_not_found: "group",
  article_author_invalid: "author",
  article_tags_invalid: "tags",
};

const PATH: Record<ArticleKind, string> = { help: "/ajuda/", blog: "/blog/" };

export function ArticleForm({
  values,
  groups,
  words,
  save,
  initial = { code: null, outcome: null },
}: {
  values: ArticleFormValues;
  groups: readonly { value: string; label: string }[];
  words: ArticleFormWords;
  save: (previous: ArticleFormState, form: FormData) => Promise<ArticleFormState>;
  /** What the act that opened this form said (a new article saved, then opened here; its publication refused). */
  initial?: ArticleFormState;
}) {
  const { state, pending, form } = useKeptForm(save, initial);
  const [title, setTitle] = useState(values.title);
  const [slug, setSlug] = useState(values.slug);
  const [typedSlug, setTypedSlug] = useState(values.id !== null);
  const [description, setDescription] = useState(values.description);
  const [body, setBody] = useState(values.body);
  const [preview, setPreview] = useState(false);
  const error = state.code ? (words.errors[state.code] ?? words.failed) : null;
  const at = state.code ? FIELD_OF[state.code] : undefined;
  const errorAt = (field: string) => (at === field ? error : null);
  // A refusal of the text is said under it: the preview gives way to the text.
  const showPreview = preview && at !== "body";
  const tab = (on: boolean) =>
    cn(
      "rounded-md px-3 py-1.5 text-sm font-semibold",
      on ? "bg-primary-tint text-text-primary" : "text-text-secondary-dark hover:bg-grey-25",
    );
  return (
    <form {...form} className="flex flex-col gap-4">
      <input type="hidden" name="article" value={values.id ?? ""} />
      <input type="hidden" name="kind" value={values.kind} />
      <Field
        name="title"
        label={words.title}
        value={title}
        onChange={(event) => {
          setTitle(event.target.value);
          if (!typedSlug && !values.published) setSlug(articleSlug(event.target.value));
        }}
        required
        minLength={ARTICLE_LIMITS.title.min}
        maxLength={ARTICLE_LIMITS.title.max}
        error={errorAt("title")}
      />
      <Field
        name="slug"
        label={words.slug}
        value={slug}
        onChange={(event) => {
          setTypedSlug(true);
          setSlug(event.target.value.toLowerCase());
        }}
        readOnly={values.published}
        required
        maxLength={ARTICLE_LIMITS.slug}
        pattern="[a-z0-9]+(-[a-z0-9]+)*"
        hint={values.published ? words.slugLocked : words.slugHint.replace("{path}", `${PATH[values.kind]}${slug}`)}
        error={errorAt("slug")}
      />
      <TextAreaField
        name="description"
        label={words.description}
        value={description}
        onChange={(event) => setDescription(event.target.value)}
        rows={2}
        required
        minLength={ARTICLE_LIMITS.description.min}
        maxLength={ARTICLE_LIMITS.description.max}
        hint={words.descriptionHint
          .replace("{count}", String(description.trim().length))
          .replace("{max}", String(ARTICLE_LIMITS.description.max))}
        error={errorAt("description")}
      />
      {values.kind === "help" ? (
        <SelectField
          name="group"
          label={words.group}
          options={groups}
          placeholder={words.groupPlaceholder}
          defaultValue={values.group}
          required
          error={errorAt("group")}
        />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2">
          <Field
            name="author"
            label={words.author}
            hint={words.authorHint}
            defaultValue={values.author}
            maxLength={ARTICLE_LIMITS.author.max}
            error={errorAt("author")}
          />
          <Field
            name="tags"
            label={words.tags}
            hint={words.tagsHint}
            defaultValue={values.tags}
            maxLength={ARTICLE_LIMITS.tags * (ARTICLE_LIMITS.tag + 2)}
            error={errorAt("tags")}
          />
        </div>
      )}
      <div className="flex flex-col gap-1.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-text-primary text-sm font-semibold">{words.body}</span>
          <div className="flex gap-1">
            <button
              type="button"
              className={tab(showPreview === false)}
              aria-pressed={showPreview === false}
              onClick={() => setPreview(false)}
            >
              {words.write}
            </button>
            <button
              type="button"
              className={tab(showPreview)}
              aria-pressed={showPreview}
              onClick={() => setPreview(true)}
            >
              {words.preview}
            </button>
          </div>
        </div>
        <TextAreaField
          name="body"
          label={words.body}
          className={cn("[&>label]:sr-only", showPreview && "hidden")}
          value={body}
          onChange={(event) => setBody(event.target.value)}
          rows={16}
          maxLength={ARTICLE_LIMITS.body}
          hint={words.bodyHint}
          error={errorAt("body")}
        />
        {showPreview ? (
          <div className="border-grey-200 bg-background-paper min-h-40 rounded-md border px-4 py-3">
            {body.trim() === "" ? (
              <p className="text-text-muted text-sm">{words.previewEmpty}</p>
            ) : (
              <Prose text={body} className="[&_a]:font-semibold [&_a]:underline" />
            )}
          </div>
        ) : null}
      </div>
      {error && !at ? <Notice tone="error">{error}</Notice> : null}
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" disabled={pending}>
          {pending ? words.saving : words.save}
        </Button>
        {values.published ? null : (
          <Button type="submit" name="publish" value="1" variant="outline" disabled={pending}>
            {words.saveAndPublish}
          </Button>
        )}
        {state.outcome && !pending ? (
          <span role="status" className="text-text-muted text-sm">
            {words.outcomes[state.outcome]}
          </span>
        ) : null}
      </div>
    </form>
  );
}

export interface GroupFormWords {
  name: string;
  slug: string;
  slugHint: string;
  save: string;
  saving: string;
  saved: string;
  failed: string;
  errors: Record<string, string>;
}

const GROUP_FIELD_OF: Record<string, string> = {
  article_group_name_invalid: "name",
  article_group_slug_invalid: "slug",
  article_group_slug_taken: "slug",
};

/** A category of the help: its name, and its address made from the name until the operator types one. */
export function GroupForm({
  values,
  words,
  save,
}: {
  values: { id: string | null; name: string; slug: string };
  words: GroupFormWords;
  save: (
    previous: { code: string | null; saved: boolean },
    form: FormData,
  ) => Promise<{ code: string | null; saved: boolean }>;
}) {
  const { state, pending, form } = useKeptForm(save, { code: null, saved: false });
  const [slug, setSlug] = useState(values.slug);
  const [typedSlug, setTypedSlug] = useState(values.id !== null);
  const error = state.code ? (words.errors[state.code] ?? words.failed) : null;
  const at = state.code ? GROUP_FIELD_OF[state.code] : undefined;
  return (
    <form {...form} className="flex flex-col gap-4">
      <input type="hidden" name="group" value={values.id ?? ""} />
      <div className="grid gap-4 sm:grid-cols-2">
        <Field
          name="name"
          label={words.name}
          defaultValue={values.name}
          onChange={(event) => {
            if (!typedSlug) setSlug(articleSlug(event.target.value, ARTICLE_LIMITS.groupSlug));
          }}
          required
          minLength={ARTICLE_LIMITS.groupName.min}
          maxLength={ARTICLE_LIMITS.groupName.max}
          error={at === "name" ? error : null}
        />
        <Field
          name="slug"
          label={words.slug}
          hint={words.slugHint}
          value={slug}
          onChange={(event) => {
            setTypedSlug(true);
            setSlug(event.target.value.toLowerCase());
          }}
          required
          maxLength={ARTICLE_LIMITS.groupSlug}
          pattern="[a-z0-9]+(-[a-z0-9]+)*"
          error={at === "slug" ? error : null}
        />
      </div>
      {error && !at ? <Notice tone="error">{error}</Notice> : null}
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" disabled={pending}>
          {pending ? words.saving : words.save}
        </Button>
        {state.saved && !pending && !state.code ? (
          <span role="status" className="text-text-muted text-sm">
            {words.saved}
          </span>
        ) : null}
      </div>
    </form>
  );
}
