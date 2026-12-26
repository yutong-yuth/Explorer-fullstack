"use client";

import type { TravelArticle, TravelCategory } from "@prisma/client";
import { format } from "date-fns";
import { Archive, Loader2, Pencil, Plus } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  archiveTravelArticle,
  createTravelArticle,
  createTravelCategory,
  updateTravelArticle,
  updateTravelCategory,
} from "@/lib/actions/travel-guides";

type ArticleRow = TravelArticle & { category: TravelCategory };
type ArticleForm = {
  title: string;
  slug: string;
  summary: string;
  content: string;
  coverImage: string;
  readingMinutes: string;
  categoryId: string;
  status: "DRAFT" | "PUBLISHED" | "ARCHIVED";
  isFeatured: boolean;
};

const blankArticle = (categoryId = ""): ArticleForm => ({
  title: "",
  slug: "",
  summary: "",
  content: "",
  coverImage: "",
  readingMinutes: "5",
  categoryId,
  status: "DRAFT",
  isFeatured: false,
});

export function TravelArticlesTable({ articles, categories }: { articles: ArticleRow[]; categories: TravelCategory[] }) {
  const router = useRouter();
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<ArticleRow | null>(null);
  const [form, setForm] = useState<ArticleForm>(blankArticle(categories.find((category) => category.isActive)?.id));
  const [saving, setSaving] = useState(false);
  const [categoryForm, setCategoryForm] = useState({ name: "", slug: "", description: "", imageUrl: "" });
  const [categorySaving, setCategorySaving] = useState(false);
  const [editingCategory, setEditingCategory] = useState<TravelCategory | null>(null);
  const [categoryEdit, setCategoryEdit] = useState({ name: "", slug: "", description: "", imageUrl: "", isActive: true });
  const [categoryEditSaving, setCategoryEditSaving] = useState(false);

  function openCreate() {
    setEditing(null);
    setForm(blankArticle(categories.find((category) => category.isActive)?.id));
    setDialogOpen(true);
  }

  function openEdit(article: ArticleRow) {
    setEditing(article);
    setForm({
      title: article.title,
      slug: article.slug,
      summary: article.summary,
      content: article.content,
      coverImage: article.coverImage,
      readingMinutes: String(article.readingMinutes),
      categoryId: article.categoryId,
      status: article.status,
      isFeatured: article.isFeatured,
    });
    setDialogOpen(true);
  }

  async function submitArticle(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    const input = { ...form, readingMinutes: Number(form.readingMinutes) };
    const result = editing
      ? await updateTravelArticle(editing.id, input)
      : await createTravelArticle(input);
    setSaving(false);
    if (!result.success) {
      toast.error(result.error ?? "Unable to save article");
      return;
    }
    toast.success(editing ? "Article updated" : "Article created");
    setDialogOpen(false);
    router.refresh();
  }

  async function submitCategory(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setCategorySaving(true);
    const result = await createTravelCategory(categoryForm);
    setCategorySaving(false);
    if (!result.success) {
      toast.error(result.error ?? "Unable to create category");
      return;
    }
    toast.success("Category created");
    setCategoryForm({ name: "", slug: "", description: "", imageUrl: "" });
    router.refresh();
  }

  function openCategory(category: TravelCategory) {
    setEditingCategory(category);
    setCategoryEdit({
      name: category.name,
      slug: category.slug,
      description: category.description,
      imageUrl: category.imageUrl,
      isActive: category.isActive,
    });
  }

  async function saveCategory(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editingCategory) return;
    setCategoryEditSaving(true);
    const result = await updateTravelCategory(editingCategory.id, categoryEdit);
    setCategoryEditSaving(false);
    if (!result.success) {
      toast.error(result.error ?? "Unable to update category");
      return;
    }
    toast.success("Category updated");
    setEditingCategory(null);
    router.refresh();
  }

  async function archiveArticle(article: ArticleRow) {
    const result = await archiveTravelArticle(article.id);
    if (!result.success) {
      toast.error(result.error ?? "Unable to archive article");
      return;
    }
    toast.success("Article archived");
    router.refresh();
  }

  const activeCategories = categories.filter((category) => category.isActive);

  return (
    <div className="mt-7 space-y-8">
      <section className="rounded-2xl border border-border bg-card p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="font-display text-xl">Categories</h2>
            <p className="mt-1 text-sm text-muted-foreground">Manage the categories visitors can browse.</p>
          </div>
        </div>
        <form onSubmit={submitCategory} className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Input required minLength={2} placeholder="Category name" value={categoryForm.name} onChange={(event) => setCategoryForm({ ...categoryForm, name: event.target.value })} />
          <Input required minLength={2} placeholder="slug-like-this" value={categoryForm.slug} onChange={(event) => setCategoryForm({ ...categoryForm, slug: event.target.value })} />
          <Input required type="url" placeholder="Category image URL" value={categoryForm.imageUrl} onChange={(event) => setCategoryForm({ ...categoryForm, imageUrl: event.target.value })} />
          <div className="flex gap-2">
            <Input required minLength={10} placeholder="Short description" value={categoryForm.description} onChange={(event) => setCategoryForm({ ...categoryForm, description: event.target.value })} />
            <Button type="submit" disabled={categorySaving} aria-label="Add category">
              {categorySaving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
            </Button>
          </div>
        </form>
        <div className="mt-4 flex flex-wrap gap-2">
          {categories.map((category) => (
            <button
              type="button"
              key={category.id}
              onClick={() => openCategory(category)}
              title="Edit category"
              className="group inline-flex items-center gap-2 rounded-full border border-border px-3 py-1.5 text-sm transition-colors hover:border-primary/40 hover:bg-secondary"
            >
              {category.name}
              <Badge variant={category.isActive ? "success" : "outline"}>{category.isActive ? "Active" : "Hidden"}</Badge>
              <Pencil className="h-3.5 w-3.5 text-muted-foreground transition-colors group-hover:text-foreground" />
            </button>
          ))}
          {categories.length === 0 && <p className="text-sm text-muted-foreground">No categories yet.</p>}
        </div>
        {categories.length > 0 && <p className="mt-2 text-xs text-muted-foreground">Click a category to edit or hide it.</p>}
      </section>

      <Dialog open={Boolean(editingCategory)} onOpenChange={(open) => !open && setEditingCategory(null)}>
        <DialogContent className="max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Edit category</DialogTitle>
          </DialogHeader>
          <form onSubmit={saveCategory} className="space-y-4">
            <div className="relative h-36 overflow-hidden rounded-xl bg-secondary">
              {categoryEdit.imageUrl && (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={categoryEdit.imageUrl} alt="" className="h-full w-full object-cover" />
              )}
              <div className="absolute inset-0 bg-gradient-to-t from-black/70 to-transparent" />
              <div className="absolute bottom-3 left-4 right-4 text-white">
                <p className="font-display text-lg">{categoryEdit.name || "Category name"}</p>
                <p className="line-clamp-1 text-xs text-white/80">{categoryEdit.description}</p>
              </div>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <Label htmlFor="cat-name">Name</Label>
                <Input id="cat-name" required minLength={2} maxLength={80} className="mt-1.5" value={categoryEdit.name}
                  onChange={(event) => setCategoryEdit({ ...categoryEdit, name: event.target.value })} />
              </div>
              <div>
                <Label htmlFor="cat-slug">Slug (web address)</Label>
                <Input id="cat-slug" required minLength={2} className="mt-1.5" value={categoryEdit.slug}
                  onChange={(event) => setCategoryEdit({ ...categoryEdit, slug: event.target.value })} />
              </div>
            </div>
            {editingCategory && categoryEdit.slug !== editingCategory.slug && (
              <p className="-mt-2 text-xs text-amber-600">Changing the slug changes this category&apos;s link; old shared links will stop working.</p>
            )}
            <div>
              <Label htmlFor="cat-image">Image URL</Label>
              <Input id="cat-image" required type="url" className="mt-1.5" value={categoryEdit.imageUrl}
                onChange={(event) => setCategoryEdit({ ...categoryEdit, imageUrl: event.target.value })} />
            </div>
            <div>
              <Label htmlFor="cat-description">Short description</Label>
              <Textarea id="cat-description" required minLength={10} maxLength={500} rows={3} className="mt-1.5" value={categoryEdit.description}
                onChange={(event) => setCategoryEdit({ ...categoryEdit, description: event.target.value })} />
            </div>
            <label className="flex cursor-pointer items-center justify-between gap-4 rounded-xl border border-border p-4">
              <span>
                <span className="block text-sm font-medium">Show on the public site</span>
                <span className="block text-xs text-muted-foreground">Hidden categories keep their articles but visitors can&apos;t browse them.</span>
              </span>
              <input type="checkbox" className="h-5 w-5 shrink-0 accent-[hsl(var(--primary))]" checked={categoryEdit.isActive}
                onChange={(event) => setCategoryEdit({ ...categoryEdit, isActive: event.target.checked })} />
            </label>
            <DialogFooter>
              <Button type="button" variant="ghost" onClick={() => setEditingCategory(null)}>Cancel</Button>
              <Button type="submit" disabled={categoryEditSaving}>
                {categoryEditSaving && <Loader2 className="h-4 w-4 animate-spin" />}
                Save changes
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <section>
        <div className="flex justify-end">
          <Button onClick={openCreate} disabled={activeCategories.length === 0}>
            <Plus className="h-4 w-4" /> New article
          </Button>
        </div>
        {activeCategories.length === 0 && <p className="mt-3 text-right text-sm text-muted-foreground">Create or activate a category before writing an article.</p>}
        <div className="mt-4 overflow-x-auto rounded-2xl border border-border">
          <table className="w-full min-w-[760px] text-sm">
            <thead className="bg-secondary/60 text-left text-xs uppercase tracking-wide text-muted-foreground">
              <tr>
                <th className="px-5 py-3">Article</th>
                <th className="px-5 py-3">Category</th>
                <th className="px-5 py-3">Status</th>
                <th className="px-5 py-3">Updated</th>
                <th className="px-5 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border bg-card">
              {articles.map((article) => (
                <tr key={article.id}>
                  <td className="px-5 py-4">
                    <p className="font-medium">{article.title}</p>
                    <p className="mt-1 text-xs text-muted-foreground">/{article.slug}{article.isFeatured ? " · Featured" : ""}</p>
                  </td>
                  <td className="px-5 py-4 text-muted-foreground">{article.category.name}</td>
                  <td className="px-5 py-4">
                    <Badge variant={article.status === "PUBLISHED" ? "success" : "outline"}>{article.status.toLowerCase()}</Badge>
                  </td>
                  <td className="px-5 py-4 text-muted-foreground">{format(article.updatedAt, "MMM d, yyyy")}</td>
                  <td className="px-5 py-4">
                    <div className="flex justify-end gap-2">
                      <Button type="button" variant="outline" size="sm" onClick={() => openEdit(article)}><Pencil className="h-3.5 w-3.5" /> Edit</Button>
                      {article.status !== "ARCHIVED" && (
                        <Button type="button" variant="ghost" size="sm" onClick={() => archiveArticle(article)} aria-label={`Archive ${article.title}`}>
                          <Archive className="h-4 w-4" />
                        </Button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {articles.length === 0 && <p className="p-10 text-center text-sm text-muted-foreground">No travel articles yet.</p>}
        </div>
      </section>

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-h-[90vh] max-w-3xl overflow-y-auto">
          <DialogHeader><DialogTitle>{editing ? "Edit travel article" : "Create travel article"}</DialogTitle></DialogHeader>
          <form onSubmit={submitArticle} className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div><Label htmlFor="article-title">Title</Label><Input id="article-title" required minLength={5} value={form.title} onChange={(event) => setForm({ ...form, title: event.target.value })} className="mt-1.5" /></div>
              <div><Label htmlFor="article-slug">URL slug</Label><Input id="article-slug" required value={form.slug} onChange={(event) => setForm({ ...form, slug: event.target.value })} className="mt-1.5" /></div>
            </div>
            <div><Label htmlFor="article-summary">Summary</Label><Textarea id="article-summary" required minLength={20} maxLength={400} rows={3} value={form.summary} onChange={(event) => setForm({ ...form, summary: event.target.value })} className="mt-1.5" /></div>
            <div><Label htmlFor="article-content">Article content</Label><Textarea id="article-content" required minLength={50} rows={12} value={form.content} onChange={(event) => setForm({ ...form, content: event.target.value })} className="mt-1.5" /></div>
            <div className="grid gap-4 sm:grid-cols-[1fr_1fr_130px]">
              <div><Label htmlFor="article-image">Cover image URL</Label><Input id="article-image" type="url" required value={form.coverImage} onChange={(event) => setForm({ ...form, coverImage: event.target.value })} className="mt-1.5" /></div>
              <div>
                <Label htmlFor="article-category">Category</Label>
                <select id="article-category" required value={form.categoryId} onChange={(event) => setForm({ ...form, categoryId: event.target.value })} className="mt-1.5 h-11 w-full rounded-lg border border-input bg-background px-3 text-sm">
                  {editing && !activeCategories.some((category) => category.id === editing.categoryId) && (
                    <option value={editing.categoryId}>Hidden: {editing.category.name}</option>
                  )}
                  {activeCategories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}
                </select>
              </div>
              <div><Label htmlFor="article-reading">Read time (min)</Label><Input id="article-reading" type="number" min={1} max={60} required value={form.readingMinutes} onChange={(event) => setForm({ ...form, readingMinutes: event.target.value })} className="mt-1.5" /></div>
            </div>
            <div className="flex flex-wrap items-center gap-5">
              <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={form.isFeatured} onChange={(event) => setForm({ ...form, isFeatured: event.target.checked })} /> Featured article</label>
              <label className="flex items-center gap-2 text-sm">
                Status
                <select value={form.status} onChange={(event) => setForm({ ...form, status: event.target.value as ArticleForm["status"] })} className="h-9 rounded-lg border border-input bg-background px-2">
                  <option value="DRAFT">Draft</option><option value="PUBLISHED">Published</option><option value="ARCHIVED">Archived</option>
                </select>
              </label>
            </div>
            <DialogFooter>
              <Button type="button" variant="ghost" onClick={() => setDialogOpen(false)}>Cancel</Button>
              <Button type="submit" disabled={saving}>{saving && <Loader2 className="h-4 w-4 animate-spin" />}{editing ? "Save changes" : "Create article"}</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
