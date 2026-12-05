import { getCategories, getMenus } from "@/lib/db";
import CategoryManager from "./CategoryManager";
import MenuManager from "./MenuManager";

export default async function MenusTab() {
  const [menus, categories] = await Promise.all([getMenus(), getCategories()]);
  return (
    <div className="space-y-10">
      <MenuManager menus={menus} categories={categories.map((c) => ({ name: c.name, emoji: c.emoji }))} />
      <CategoryManager categories={categories} />
    </div>
  );
}
