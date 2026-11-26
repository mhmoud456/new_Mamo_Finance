import { useEffect, useState } from "react";
import { Check, Pencil, Plus, PlusCircle, Trash2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { CURRENCIES, formatShortDate, money, type Currency } from "@/lib/format";
import type { Dictionary, Language } from "@/lib/i18n";
import { EmptyState } from "./SharedPrimitives";

export function GoalsView({
  t,
  lang,
  data,
  currency,
  onCreate,
  onUpdate,
  onDelete,
}: {
  t: Dictionary;
  lang: Language;
  data: any[];
  currency: Currency;
  onCreate: (input: {
    name: string;
    targetAmount: number;
    currentAmount: number;
    currency: Currency;
    deadline?: Date;
  }) => void;
  onUpdate: (input: {
    id: string;
    name?: string;
    targetAmount?: number;
    currentAmount?: number;
  }) => void;
  onDelete: (id: string) => void;
}) {
  const [name, setName] = useState("");
  const [target, setTarget] = useState("");
  const [current, setCurrent] = useState("0");
  const [goalCurrency, setGoalCurrency] = useState<Currency>(currency);
  const [deadline, setDeadline] = useState("");

  const [depositId, setDepositId] = useState<string | null>(null);
  const [depositVal, setDepositVal] = useState("");

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState("");
  const [editTarget, setEditTarget] = useState("");

  useEffect(() => {
    setGoalCurrency(currency);
  }, [currency]);

  const submit = () => {
    if (!name.trim() || !target || Number(target) <= 0) return;
    onCreate({
      name: name.trim(),
      targetAmount: Number(target),
      currentAmount: Math.max(0, Number(current || 0)),
      currency: goalCurrency,
      deadline: deadline ? new Date(deadline) : undefined,
    });
    setName("");
    setTarget("");
    setCurrent("0");
    setDeadline("");
  };

  const commitDeposit = (g: any) => {
    const add = Number(depositVal);
    if (!add || add <= 0) return;
    onUpdate({ id: String(g.id), currentAmount: Number(g.currentAmount) + add });
    setDepositId(null);
    setDepositVal("");
  };

  const commitEdit = (id: string) => {
    if (!editName.trim() || !editTarget || Number(editTarget) <= 0) return;
    onUpdate({ id, name: editName.trim(), targetAmount: Number(editTarget) });
    setEditingId(null);
  };

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-2xl font-bold tracking-tight">{t.goals}</h2>
        <p className="mt-0.5 text-sm text-muted-foreground tabular-nums">
          {data.length} {t.goals}
        </p>
      </div>

      <Card className="rounded-xl border border-border/80 shadow-none">
        <CardContent className="grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-[1.2fr_140px_130px_105px_150px_auto]">
          <Input
            value={name}
            onChange={e => setName(e.target.value)}
            placeholder={t.goalName}
          />
          <Input
            type="number"
            min="0"
            step="0.01"
            value={target}
            onChange={e => setTarget(e.target.value)}
            placeholder={t.targetAmount}
            className="tabular-nums"
          />
          <Input
            type="number"
            min="0"
            step="0.01"
            value={current}
            onChange={e => setCurrent(e.target.value)}
            placeholder={t.currentAmount}
            className="tabular-nums"
          />
          <Select
            value={goalCurrency}
            onValueChange={v => setGoalCurrency(v as Currency)}
          >
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {CURRENCIES.map(c => (
                <SelectItem key={c} value={c}>
                  {c}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Input
            type="date"
            value={deadline}
            onChange={e => setDeadline(e.target.value)}
            className="tabular-nums"
          />
          <Button onClick={submit} className="whitespace-nowrap">
            <Plus className="me-1.5 h-4 w-4" />
            {t.add}
          </Button>
        </CardContent>
      </Card>

      {data.length ? (
        <div className="grid gap-4 md:grid-cols-2">
          {data.map((g: any) => {
            const targetNum = Number(g.targetAmount);
            const currentNum = Number(g.currentAmount);
            const pct =
              targetNum > 0 ? Math.min(100, (currentNum / targetNum) * 100) : 0;
            const remaining = Math.max(0, targetNum - currentNum);
            const isDepositing = depositId === String(g.id);
            const isEditing = editingId === String(g.id);

            return (
              <Card
                key={g.id}
                className="rounded-xl border border-border/80 shadow-none"
              >
                <CardContent className="p-5">
                  {isEditing ? (
                    <div className="space-y-3">
                      <Input
                        value={editName}
                        onChange={e => setEditName(e.target.value)}
                      />
                      <div className="flex gap-2">
                        <Input
                          type="number"
                          value={editTarget}
                          onChange={e => setEditTarget(e.target.value)}
                          className="tabular-nums"
                        />
                        <Button size="icon" onClick={() => commitEdit(String(g.id))}>
                          <Check className="h-4 w-4" />
                        </Button>
                        <Button
                          size="icon"
                          variant="outline"
                          onClick={() => setEditingId(null)}
                        >
                          <X className="h-4 w-4" />
                        </Button>
                      </div>
                    </div>
                  ) : (
                    <>
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="truncate font-bold">{g.name}</p>
                          <p className="mt-1 text-sm text-muted-foreground tabular-nums">
                            {money(currentNum, g.currency, lang)} /{" "}
                            {money(targetNum, g.currency, lang)}
                          </p>
                        </div>
                        <div className="flex shrink-0 items-center gap-1">
                          <span className="me-1 text-sm font-bold tabular-nums text-primary">
                            {pct.toFixed(0)}%
                          </span>
                          <Button
                            size="icon"
                            variant="ghost"
                            className="h-8 w-8 text-muted-foreground"
                            onClick={() => {
                              setEditingId(String(g.id));
                              setEditName(g.name);
                              setEditTarget(String(g.targetAmount));
                            }}
                            title={t.edit}
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </Button>
                          <Button
                            size="icon"
                            variant="ghost"
                            className="h-8 w-8 text-muted-foreground hover:text-destructive"
                            onClick={() => onDelete(String(g.id))}
                            title={t.delete}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        </div>
                      </div>

                      <Progress value={pct} className="mt-4" />

                      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
                        <span className="tabular-nums">
                          {remaining === 0
                            ? t.completed
                            : `${t.remaining}: ${money(remaining, g.currency, lang)}`}
                          {" · "}
                          {g.deadline
                            ? formatShortDate(g.deadline, lang)
                            : t.noDeadline}
                        </span>

                        {!isDepositing ? (
                          <Button
                            size="sm"
                            variant="outline"
                            className="h-7 gap-1 px-2.5 text-xs"
                            onClick={() => {
                              setDepositId(String(g.id));
                              setDepositVal("");
                            }}
                          >
                            <PlusCircle className="h-3.5 w-3.5" />
                            {t.deposit}
                          </Button>
                        ) : null}
                      </div>

                      {isDepositing ? (
                        <div className="mt-3 flex gap-2 border-t border-border/70 pt-3">
                          <Input
                            type="number"
                            min="0"
                            step="0.01"
                            value={depositVal}
                            onChange={e => setDepositVal(e.target.value)}
                            placeholder={t.addDeposit}
                            className="h-8 text-sm tabular-nums"
                            autoFocus
                          />
                          <Button
                            size="sm"
                            className="h-8"
                            onClick={() => commitDeposit(g)}
                          >
                            {t.save}
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            className="h-8"
                            onClick={() => setDepositId(null)}
                          >
                            <X className="h-3.5 w-3.5" />
                          </Button>
                        </div>
                      ) : null}
                    </>
                  )}
                </CardContent>
              </Card>
            );
          })}
        </div>
      ) : (
        <EmptyState text={t.noData} />
      )}
    </div>
  );
}
