import { Download, FileJson, Plus, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { localizeCategoryName, type Dictionary, type Language } from "@/lib/i18n";
import { TransactionRows } from "./SharedPrimitives";

export function TransactionsView({
  t,
  lang,
  data,
  categories,
  search,
  setSearch,
  txType,
  setTxType,
  categoryFilter,
  setCategoryFilter,
  rangeFilter,
  setRangeFilter,
  txSort,
  setTxSort,
  categoryMap,
  paymentMap,
  onAddNew,
  onEdit,
  onDelete,
  onExport,
}: {
  t: Dictionary;
  lang: Language;
  data: any[];
  categories: any[];
  search: string;
  setSearch: (v: string) => void;
  txType: "INCOME" | "EXPENSE" | undefined;
  setTxType: (v: "INCOME" | "EXPENSE" | undefined) => void;
  categoryFilter: string | undefined;
  setCategoryFilter: (v: string | undefined) => void;
  rangeFilter: "all" | "month" | "30d";
  setRangeFilter: (v: "all" | "month" | "30d") => void;
  txSort: "newest" | "oldest" | "highest" | "lowest";
  setTxSort: (v: "newest" | "oldest" | "highest" | "lowest") => void;
  categoryMap: Map<string, { name: string; color?: string | null }>;
  paymentMap: Map<string, string>;
  onAddNew: () => void;
  onEdit: (row: any) => void;
  onDelete: (id: string) => void;
  onExport: (kind: "csv" | "json") => void;
}) {
  return (
    <div className="space-y-5">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h2 className="text-2xl font-bold tracking-tight">{t.transactions}</h2>
          <p className="mt-0.5 text-sm text-muted-foreground tabular-nums">
            {data.length} {t.transactions}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" size="sm" onClick={() => onExport("csv")}>
            <Download className="me-1.5 h-3.5 w-3.5" />
            CSV
          </Button>
          <Button variant="outline" size="sm" onClick={() => onExport("json")}>
            <FileJson className="me-1.5 h-3.5 w-3.5" />
            JSON
          </Button>
          <Button size="sm" onClick={onAddNew}>
            <Plus className="me-1.5 h-3.5 w-3.5" />
            {t.add}
          </Button>
        </div>
      </div>

      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-[1fr_130px_160px_140px_140px]">
        <div className="relative">
          <Search className="absolute start-3 top-3 h-4 w-4 text-muted-foreground" />
          <Input
            value={search}
            onChange={e => setSearch(e.target.value)}
            placeholder={t.searchPlaceholder}
            className="ps-9"
          />
        </div>

        <Select
          value={txType ?? "ALL"}
          onValueChange={v =>
            setTxType(v === "ALL" ? undefined : (v as "INCOME" | "EXPENSE"))
          }
        >
          <SelectTrigger>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="ALL">{t.allTypes}</SelectItem>
            <SelectItem value="EXPENSE">{t.expense}</SelectItem>
            <SelectItem value="INCOME">{t.income}</SelectItem>
          </SelectContent>
        </Select>

        <Select
          value={categoryFilter ?? "ALL"}
          onValueChange={v => setCategoryFilter(v === "ALL" ? undefined : v)}
        >
          <SelectTrigger>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="ALL">{t.allCategories}</SelectItem>
            {categories.map((c: any) => (
              <SelectItem key={c.id} value={String(c.id)}>
                {localizeCategoryName(c.name, lang)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <Select
          value={rangeFilter}
          onValueChange={v => setRangeFilter(v as typeof rangeFilter)}
        >
          <SelectTrigger>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">{t.rangeAll}</SelectItem>
            <SelectItem value="month">{t.rangeMonth}</SelectItem>
            <SelectItem value="30d">{t.range30}</SelectItem>
          </SelectContent>
        </Select>

        <Select
          value={txSort}
          onValueChange={v => setTxSort(v as typeof txSort)}
        >
          <SelectTrigger>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="newest">{t.sortNewest}</SelectItem>
            <SelectItem value="oldest">{t.sortOldest}</SelectItem>
            <SelectItem value="highest">{t.sortHighest}</SelectItem>
            <SelectItem value="lowest">{t.sortLowest}</SelectItem>
          </SelectContent>
        </Select>
      </div>

      <Card className="rounded-xl border border-border/80 shadow-none">
        <CardContent className="p-4">
          <TransactionRows
            data={data}
            t={t}
            lang={lang}
            categoryMap={categoryMap}
            paymentMap={paymentMap}
            onEdit={onEdit}
            onDelete={onDelete}
          />
        </CardContent>
      </Card>
    </div>
  );
}
