import type { Bank } from '../lib/api';
import { BankMark } from './BankMark';

export function BankPicker({ banks, value, onChange, emptyLabel = 'Выберите банк', allowEmpty = false }: { banks: Bank[]; value: number; onChange: (id: number) => void; emptyLabel?: string; allowEmpty?: boolean }) {
  const selected = banks.find(bank => bank.id === value);
  const choose = (id: number, target: HTMLButtonElement) => { onChange(id); target.closest('details')?.removeAttribute('open'); };
  return <details className="bank-picker"><summary><BankMark name={selected?.name ?? ''}/><span>{selected?.name ?? emptyLabel}</span><span aria-hidden="true">⌄</span></summary><div className="bank-picker-list">{allowEmpty && <button type="button" aria-pressed={!value} onClick={e => choose(0, e.currentTarget)}>{emptyLabel}</button>}{banks.map(bank => <button type="button" key={bank.id} aria-pressed={bank.id === value} onClick={e => choose(bank.id, e.currentTarget)}><BankMark name={bank.name}/>{bank.name}</button>)}</div></details>;
}
