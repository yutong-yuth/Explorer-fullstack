"use client";

import * as DropdownMenu from "@radix-ui/react-dropdown-menu";
import { Camera, Check, IdCard, Images, Loader2, MailCheck, Trash2, Upload } from "lucide-react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { useSession } from "next-auth/react";
import { useRef, useState } from "react";
import { toast } from "sonner";

import { UserAvatar } from "@/components/account/user-avatar";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { requestEmailChange } from "@/lib/actions/email-change";
import { updateProfile } from "@/lib/actions/account";
import { useLanguage } from "@/lib/language";
import { shrinkPhoto } from "@/lib/shrink-photo";

const MAX_PHOTO_BYTES = 25 * 1024 * 1024;
type ProfileValues = {
  name: string;
  phone: string;
  nationality: string;
  city: string;
  dateOfBirth: string;
  gender: "" | "female" | "male" | "non-binary" | "prefer-not-to-say";
  preferredLanguage: "en" | "km";
  bio: string;
};

export function ProfileForm({
  defaultValues,
  email,
  emailVerified,
  image,
  photos,
  emailChangeResult,
}: {
  defaultValues: ProfileValues;
  email: string;
  emailVerified: boolean;
  image: string | null;
  photos: { id: string; url: string }[];
  emailChangeResult?: string;
}) {
  const [values, setValues] = useState(defaultValues);
  const [currentImage, setCurrentImage] = useState(image);
  const [newEmail, setNewEmail] = useState("");
  const [verificationSentTo, setVerificationSentTo] = useState("");
  const [saving, setSaving] = useState(false);
  const [photoLoading, setPhotoLoading] = useState(false);
  const [busyPhotoId, setBusyPhotoId] = useState<string | null>(null);
  const [emailLoading, setEmailLoading] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const router = useRouter();
  const { update: updateSession } = useSession();
  const { locale, setLocale, t } = useLanguage();

  async function saveProfile(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    try {
      const result = await updateProfile(values);
      if (!result.success) {
        toast.error(result.error ?? t("Could not update profile"));
        return;
      }
      toast.success(t("Profile updated"));
      if (locale !== values.preferredLanguage) setLocale(values.preferredLanguage);
      await updateSession();
      router.refresh();
    } catch (error) {
      console.error("Profile update failed:", error);
      toast.error(t("Could not update profile"));
    } finally {
      setSaving(false);
    }
  }

  async function uploadPhoto(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = "";
    if (!file) return;
    if (file.size > MAX_PHOTO_BYTES) {
      toast.error(t("Use an image smaller than 25 MB."));
      return;
    }

    setPhotoLoading(true);
    try {
      const formData = new FormData();
      formData.append("file", await shrinkPhoto(file));
      const response = await fetch("/api/account/profile-image", { method: "POST", body: formData });
      const result = (await response.json()) as { url?: string; error?: string };
      if (!response.ok || !result.url) {
        toast.error(result.error ?? t("Photo upload failed"));
        return;
      }
      setCurrentImage(result.url);
      await updateSession();
      router.refresh();
      toast.success(t("Profile photo updated"));
    } catch (error) {
      console.error("Profile photo upload failed:", error);
      toast.error(t("Photo upload failed"));
    } finally {
      setPhotoLoading(false);
    }
  }

  async function removePhoto() {
    if (!window.confirm(t("Remove your profile photo?"))) return;
    setPhotoLoading(true);
    try {
      const response = await fetch("/api/account/profile-image", { method: "DELETE" });
      const result = (await response.json()) as { url?: string | null; error?: string };
      if (!response.ok) {
        toast.error(result.error ?? t("Could not remove photo"));
        return;
      }
      setCurrentImage(null);
      await updateSession();
      router.refresh();
      toast.success(t("Profile photo removed"));
    } catch (error) {
      console.error("Profile photo removal failed:", error);
      toast.error(t("Could not remove photo"));
    } finally {
      setPhotoLoading(false);
    }
  }

  async function usePreviousPhoto(photo: { id: string; url: string }) {
    setBusyPhotoId(photo.id);
    try {
      const response = await fetch("/api/account/profile-image", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ photoId: photo.id }),
      });
      const result = (await response.json()) as { url?: string; error?: string };
      if (!response.ok || !result.url) {
        toast.error(result.error ?? t("Could not change photo"));
        return;
      }
      setCurrentImage(result.url);
      setPickerOpen(false);
      await updateSession();
      router.refresh();
      toast.success(t("Profile photo updated"));
    } catch (error) {
      console.error("Switching profile photo failed:", error);
      toast.error(t("Could not change photo"));
    } finally {
      setBusyPhotoId(null);
    }
  }

  async function deletePreviousPhoto(photo: { id: string; url: string }) {
    if (!window.confirm(t("Delete this photo permanently?"))) return;
    setBusyPhotoId(photo.id);
    try {
      const response = await fetch(`/api/account/profile-image?photoId=${encodeURIComponent(photo.id)}`, { method: "DELETE" });
      const result = (await response.json()) as { url?: string | null; error?: string };
      if (!response.ok) {
        toast.error(result.error ?? t("Could not delete photo"));
        return;
      }
      setCurrentImage(result.url ?? null);
      await updateSession();
      router.refresh();
      toast.success(t("Photo deleted"));
    } catch (error) {
      console.error("Deleting profile photo failed:", error);
      toast.error(t("Could not delete photo"));
    } finally {
      setBusyPhotoId(null);
    }
  }

  async function sendEmailVerification(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setEmailLoading(true);
    try {
      const result = await requestEmailChange(newEmail);
      if (!result.success) {
        toast.error(result.error ?? t("Could not send verification email"));
        return;
      }
      setVerificationSentTo(newEmail);
      toast.success(t("Verification link sent. Check your new email address."));
    } catch (error) {
      console.error("Email change request failed:", error);
      toast.error(t("Could not send verification email"));
    } finally {
      setEmailLoading(false);
    }
  }

  function updateGender(value: string) {
    if (value === "" || value === "female" || value === "male" || value === "non-binary" || value === "prefer-not-to-say") {
      setValues({ ...values, gender: value });
    }
  }

  function updateLanguage(value: string) {
    if (value === "en" || value === "km") setValues({ ...values, preferredLanguage: value });
  }

  const menuItem =
    "flex cursor-pointer items-center gap-2.5 rounded-lg px-3 py-2 text-sm outline-none data-[highlighted]:bg-secondary";
  const fieldClass =
    "mt-1.5 flex h-11 w-full rounded-lg border border-input bg-card px-3.5 text-sm text-foreground transition-[border-color,box-shadow] focus:border-primary focus:outline-none focus:ring-4 focus:ring-primary/15";

  return (
    <div className="mt-6 space-y-5">
      <Section icon={Camera} tint="bg-sunset/10 text-sunset" title={t("Profile photo")} description={t("A clear photo helps your guide recognise you on the day of your trip.")}>
        <div className="flex items-center gap-5">
          <DropdownMenu.Root modal={false}>
            <DropdownMenu.Trigger asChild>
              <button
                type="button"
                disabled={photoLoading}
                aria-label={t("Change profile photo")}
                className="group relative shrink-0 rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-4 focus-visible:ring-offset-background disabled:cursor-wait"
              >
                <UserAvatar image={currentImage} name={values.name || email} sizes="112px" className="h-24 w-24 bg-primary text-3xl text-primary-foreground ring-4 ring-primary/10 sm:h-28 sm:w-28" />
                <span className="absolute inset-0 flex items-center justify-center rounded-full bg-black/0 text-white transition group-hover:bg-black/15">
                  {photoLoading && <Loader2 className="h-6 w-6 animate-spin" />}
                </span>
                <span className="absolute bottom-0.5 right-0.5 flex h-8 w-8 items-center justify-center rounded-full border-2 border-card bg-sunset text-sunset-foreground shadow-sm">
                  <Camera className="h-4 w-4" aria-hidden="true" />
                </span>
              </button>
            </DropdownMenu.Trigger>
            <DropdownMenu.Portal>
              <DropdownMenu.Content
                align="start"
                sideOffset={8}
                className="z-50 min-w-56 rounded-xl border border-border bg-card p-1 text-foreground shadow-xl shadow-black/10 data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=open]:zoom-in-95"
              >
                <DropdownMenu.Item onSelect={() => fileInputRef.current?.click()} className={menuItem}>
                  <Upload className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
                  {t("Upload new photo")}
                </DropdownMenu.Item>
                {photos.length > 0 && (
                  <DropdownMenu.Item onSelect={() => setPickerOpen(true)} className={menuItem}>
                    <Images className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
                    {t("Choose from your photos")}
                  </DropdownMenu.Item>
                )}
                {currentImage && (
                  <>
                    <DropdownMenu.Separator className="my-1 h-px bg-border" />
                    <DropdownMenu.Item onSelect={removePhoto} className={`${menuItem} text-destructive`}>
                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                      {t("Remove photo")}
                    </DropdownMenu.Item>
                  </>
                )}
              </DropdownMenu.Content>
            </DropdownMenu.Portal>
          </DropdownMenu.Root>

          <div className="min-w-0">
            <p className="font-medium">{values.name || email}</p>
            <p className="mt-0.5 text-sm text-muted-foreground">{t("Click your photo to change it.")}</p>
            <p className="mt-0.5 text-xs text-muted-foreground">{t("JPG, PNG, or WebP up to 25 MB.")}</p>
          </div>

          <input
            ref={fileInputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            className="sr-only"
            tabIndex={-1}
            aria-hidden="true"
            disabled={photoLoading}
            onChange={uploadPhoto}
          />
        </div>

        <Dialog open={pickerOpen} onOpenChange={setPickerOpen}>
          <DialogContent className="max-w-xl">
            <DialogHeader>
              <DialogTitle className="text-lg font-semibold">{t("Your photos")}</DialogTitle>
              <DialogDescription>{t("Click a photo to use it again.")}</DialogDescription>
            </DialogHeader>
            <ul className="grid grid-cols-3 gap-3 sm:grid-cols-4">
              {photos.map((photo) => {
                const isCurrent = photo.url === currentImage;
                const busy = busyPhotoId === photo.id;
                return (
                  <li key={photo.id} className="group relative">
                    <button
                      type="button"
                      onClick={() => !isCurrent && usePreviousPhoto(photo)}
                      disabled={busy || photoLoading}
                      aria-label={isCurrent ? t("Current photo") : t("Use this photo")}
                      aria-pressed={isCurrent}
                      className={`relative block aspect-square w-full overflow-hidden rounded-xl bg-secondary ring-2 ring-offset-2 ring-offset-card transition ${
                        isCurrent ? "ring-primary" : "ring-transparent hover:ring-border"
                      }`}
                    >
                      <Image src={photo.url} alt="" fill sizes="140px" className="object-cover" />
                      {busy && (
                        <span className="absolute inset-0 flex items-center justify-center bg-black/40">
                          <Loader2 className="h-5 w-5 animate-spin text-white" />
                        </span>
                      )}
                    </button>
                    {isCurrent ? (
                      <span className="pointer-events-none absolute left-2 top-2 inline-flex items-center gap-1 rounded-full bg-primary px-2 py-0.5 text-[11px] font-medium text-primary-foreground">
                        <Check className="h-3 w-3" aria-hidden="true" />
                        {t("Current")}
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => deletePreviousPhoto(photo)}
                        disabled={busy || photoLoading}
                        aria-label={t("Delete this photo")}
                        className="absolute right-2 top-2 flex h-7 w-7 items-center justify-center rounded-full bg-black/60 text-white opacity-100 transition hover:bg-destructive sm:opacity-0 sm:group-hover:opacity-100 sm:focus-visible:opacity-100"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </li>
                );
              })}
            </ul>
            <div className="mt-6 flex justify-end">
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  setPickerOpen(false);
                  fileInputRef.current?.click();
                }}
              >
                <Upload className="h-4 w-4" />
                {t("Upload new photo")}
              </Button>
            </div>
          </DialogContent>
        </Dialog>
      </Section>

      <Section icon={IdCard} tint="bg-primary/10 text-primary" title={t("Personal details")} description={t("Only information needed to manage your account and bookings.")}>
        <form onSubmit={saveProfile}>
          <div className="grid gap-x-4 gap-y-5 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <Label htmlFor="profile-name">{t("Full name")}</Label>
              <Input id="profile-name" autoComplete="name" required minLength={2} maxLength={80} value={values.name} onChange={(event) => setValues({ ...values, name: event.target.value })} className="mt-1.5" />
            </div>
            <div>
              <Label htmlFor="profile-phone">{t("Phone")}</Label>
              <Input id="profile-phone" type="tel" autoComplete="tel" maxLength={30} value={values.phone} onChange={(event) => setValues({ ...values, phone: event.target.value })} className="mt-1.5" />
            </div>
            <div>
              <Label htmlFor="profile-birth-date">{t("Date of birth")}</Label>
              <Input id="profile-birth-date" type="date" autoComplete="bday" max={new Date().toISOString().slice(0, 10)} value={values.dateOfBirth} onChange={(event) => setValues({ ...values, dateOfBirth: event.target.value })} className="mt-1.5" />
            </div>
            <div>
              <Label htmlFor="profile-country">{t("Country / nationality")}</Label>
              <Input id="profile-country" autoComplete="country-name" maxLength={60} value={values.nationality} onChange={(event) => setValues({ ...values, nationality: event.target.value })} className="mt-1.5" />
            </div>
            <div>
              <Label htmlFor="profile-city">{t("City")}</Label>
              <Input id="profile-city" autoComplete="address-level2" maxLength={80} value={values.city} onChange={(event) => setValues({ ...values, city: event.target.value })} className="mt-1.5" />
            </div>
            <div>
              <Label htmlFor="profile-gender">{t("Gender")}</Label>
              <select id="profile-gender" value={values.gender} onChange={(event) => updateGender(event.target.value)} className={fieldClass}>
                <option value="">{t("Select an option")}</option>
                <option value="female">{t("Female")}</option>
                <option value="male">{t("Male")}</option>
                <option value="non-binary">{t("Non-binary")}</option>
                <option value="prefer-not-to-say">{t("Prefer not to say")}</option>
              </select>
            </div>
            <div>
              <Label htmlFor="profile-language">{t("Preferred language")}</Label>
              <select id="profile-language" value={values.preferredLanguage} onChange={(event) => updateLanguage(event.target.value)} className={fieldClass}>
                <option value="en">{t("English")}</option>
                <option value="km">{t("Khmer")}</option>
              </select>
            </div>
            <div className="sm:col-span-2">
              <div className="flex items-baseline justify-between">
                <Label htmlFor="profile-bio">{t("About you")}</Label>
                <span className="text-xs text-muted-foreground">{values.bio.length}/240</span>
              </div>
              <textarea id="profile-bio" maxLength={240} rows={3} value={values.bio} onChange={(event) => setValues({ ...values, bio: event.target.value })} className="mt-1.5 w-full resize-none rounded-lg border border-input bg-card px-3.5 py-3 text-sm text-foreground transition-[border-color,box-shadow] placeholder:text-muted-foreground focus:border-primary focus:outline-none focus:ring-4 focus:ring-primary/15" />
            </div>
          </div>

          <div className="mt-6 flex justify-end">
            <Button type="submit" disabled={saving}>
              {saving && <Loader2 className="h-4 w-4 animate-spin" />}
              {t("Save changes")}
            </Button>
          </div>
        </form>
      </Section>

      <Section icon={MailCheck} tint="bg-sky-500/10 text-sky-600 dark:text-sky-400" title={t("Email address")} description={t("A verification link is required before a new email becomes your sign-in address.")}>
        <div className="flex flex-wrap items-center gap-3 rounded-xl border border-sky-500/20 bg-sky-500/[0.06] px-4 py-3">
          <p className="min-w-0 flex-1 break-all text-sm font-medium">{email}</p>
          <span
            className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${
              emailVerified
                ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                : "bg-amber-500/10 text-amber-700 dark:text-amber-300"
            }`}
          >
            {emailVerified ? t("Verified") : t("Not verified")}
          </span>
        </div>

        {emailChangeResult === "verified" && <p role="status" className="mt-4 rounded-lg bg-emerald-500/10 p-3 text-sm text-emerald-700 dark:text-emerald-300">{t("Your email address has been verified and updated.")}</p>}
        {emailChangeResult === "invalid" && <p role="alert" className="mt-4 rounded-lg bg-destructive/10 p-3 text-sm text-destructive">{t("This verification link is invalid or has expired. Request a new one.")}</p>}
        {emailChangeResult === "in-use" && <p role="alert" className="mt-4 rounded-lg bg-destructive/10 p-3 text-sm text-destructive">{t("That email address is already associated with another account.")}</p>}

        <form onSubmit={sendEmailVerification} className="mt-5">
          <Label htmlFor="new-email">{t("New email address")}</Label>
          <div className="mt-1.5 flex flex-col gap-3 sm:flex-row">
            <Input
              id="new-email"
              type="email"
              autoComplete="email"
              required
              maxLength={254}
              value={newEmail}
              onChange={(event) => {
                setNewEmail(event.target.value);
                setVerificationSentTo("");
              }}
              placeholder="you@example.com"
              className="flex-1"
            />
            <Button type="submit" variant="outline" disabled={emailLoading}>
              {emailLoading && <Loader2 className="h-4 w-4 animate-spin" />}
              {t("Send verification")}
            </Button>
          </div>
        </form>
        {verificationSentTo && (
          <p role="status" className="mt-3 text-sm text-muted-foreground">
            {t("Verification link sent to")} {verificationSentTo}.
          </p>
        )}
      </Section>
    </div>
  );
}

/** One settings card: coloured icon, title and help text on top, controls below. */
function Section({
  icon: Icon,
  tint,
  title,
  description,
  children,
}: {
  icon: React.ComponentType<{ className?: string }>;
  tint: string;
  title: string;
  description: string;
  children: React.ReactNode;
}) {
  return (
    <section className="rounded-2xl border border-border bg-card p-5 sm:p-6">
      <div className="flex items-start gap-3.5 border-b border-border pb-4">
        <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${tint}`}>
          <Icon className="h-5 w-5" />
        </span>
        <div className="min-w-0">
          <h2 className="text-base font-semibold">{title}</h2>
          <p className="mt-0.5 text-sm text-muted-foreground">{description}</p>
        </div>
      </div>
      <div className="pt-5">{children}</div>
    </section>
  );
}
