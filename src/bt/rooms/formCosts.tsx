import { useId } from 'react'
import { Field } from '../dashboard/ui'
import {
  calculateRoomCosts,
  expenseLabels,
  expenseModes,
  formatPaise,
  type RoomCosts,
  type RoomExpense,
  type ExpenseMode,
} from './model'

// DOM numeric values stay in rupees; the model and RPC use whole paise throughout.
function MoneyField({
  label,
  amount,
  onChange,
  required = false,
}: {
  label: string
  amount: number
  onChange: (p: number) => void
  required?: boolean
}) {
  return (
    <Field label={label}>
      <input
        type="number"
        min="0"
        step=".01"
        max="1000000000"
        inputMode="decimal"
        required={required}
        defaultValue={amount ? (amount / 100).toFixed(2) : ''}
        onChange={(e) => onChange(Math.round((e.currentTarget.valueAsNumber || 0) * 100))}
      />
    </Field>
  )
}

export function FormCosts({
  costs,
  seeking,
  onChange,
}: {
  costs: RoomCosts
  seeking: boolean
  onChange: (c: RoomCosts) => void
}) {
  const heading = useId()
  const patch = (delta: Partial<RoomCosts>) => onChange({ ...costs, ...delta })
  function expense(key: string, delta: Partial<RoomExpense>) {
    patch({ expenses: costs.expenses.map((row) => (row.key === key ? { ...row, ...delta } : row)) })
  }
  if (seeking)
    return (
      <section aria-labelledby={heading}>
        <h3 id={heading}>Your accommodation budget</h3>
        <div className="room-form-grid">
          <MoneyField
            label="Minimum monthly rent (₹)"
            amount={costs.minBudgetPaise}
            onChange={(v) => patch({ minBudgetPaise: v })}
          />
          <MoneyField
            label="Maximum monthly rent (₹)"
            amount={costs.maxBudgetPaise}
            required
            onChange={(v) => patch({ maxBudgetPaise: v })}
          />
          <MoneyField
            label="Maximum refundable deposit (₹)"
            amount={costs.maxDepositPaise}
            onChange={(v) => patch({ maxDepositPaise: v })}
          />
          <MoneyField
            label="Preferred total monthly expense (₹)"
            amount={costs.targetMonthlyPaise}
            onChange={(v) => patch({ targetMonthlyPaise: v })}
          />
        </div>
      </section>
    )
  let totals
  try {
    totals = calculateRoomCosts(costs)
  } catch {
    /* Show the totals when the fields are valid. */
  }
  return (
    <section aria-labelledby={heading}>
      <h3 id={heading}>Rent and refundable deposit</h3>
      <div className="room-form-grid">
        <MoneyField
          label="Total property rent per month (₹)"
          amount={costs.rentPaise}
          required
          onChange={(v) => patch({ rentPaise: v })}
        />
        <MoneyField
          label="Total security deposit (₹)"
          amount={costs.depositPaise}
          onChange={(v) => patch({ depositPaise: v })}
        />
        <Field label="People sharing household costs">
          <input
            type="number"
            min="1"
            max="100"
            required
            value={costs.occupants || ''}
            onChange={(e) => patch({ occupants: e.target.valueAsNumber || 0 })}
          />
        </Field>
        <Field label="How are rent and deposit split?">
          <select
            value={costs.split}
            onChange={(e) => patch({ split: e.target.value as RoomCosts['split'] })}
          >
            <option value="equal">Equal shares</option>
            <option value="custom">Custom contribution for this place</option>
          </select>
        </Field>
        {costs.split === 'custom' && (
          <>
            <MoneyField
              label="Individual monthly rent (₹)"
              amount={costs.customRentPaise}
              required
              onChange={(v) => patch({ customRentPaise: v })}
            />
            <MoneyField
              label="Individual refundable deposit (₹)"
              amount={costs.customDepositPaise}
              onChange={(v) => patch({ customDepositPaise: v })}
            />
          </>
        )}
      </div>
      <h3>Additional expenses</h3>
      <p>
        For shared charges enter the household total. For fixed and usage-based charges enter the
        incoming roommate’s share.
      </p>
      <div className="room-expense-list">
        {costs.expenses.map((row) => (
          <fieldset key={row.key} className="room-expense">
            <legend>{expenseLabels[row.key]}</legend>
            <Field label="Arrangement">
              <select
                value={row.mode}
                onChange={(e) => expense(row.key, { mode: e.target.value as ExpenseMode })}
              >
                {Object.entries(expenseModes).map(([key, label]) => (
                  <option key={key} value={key}>
                    {label}
                  </option>
                ))}
              </select>
            </Field>
            {row.mode !== 'included' && row.mode !== 'na' && (
              <>
                <MoneyField
                  label={
                    row.mode === 'shared'
                      ? 'Household total (₹)'
                      : row.mode === 'usage'
                        ? 'Estimated per person (₹)'
                        : 'Per person (₹)'
                  }
                  amount={row.amountPaise}
                  onChange={(v) => expense(row.key, { amountPaise: v })}
                />
                {row.mode !== 'usage' && (
                  <label className="room-check">
                    <input
                      type="checkbox"
                      checked={row.estimated}
                      onChange={(e) => expense(row.key, { estimated: e.target.checked })}
                    />
                    Estimated amount
                  </label>
                )}
              </>
            )}
          </fieldset>
        ))}
      </div>
      {totals && (
        <aside aria-label="Cost per person" className="room-cost-summary" aria-live="polite">
          <h3>Cost per person</h3>
          <dl>
            <div>
              <dt>Monthly rent</dt>
              <dd>{formatPaise(totals.rentPaise)}</dd>
            </div>
            <div>
              <dt>
                {totals.monthlyEstimated ? 'Estimated monthly expenses' : 'Total monthly expenses'}
              </dt>
              <dd>{formatPaise(totals.monthlyPaise)}</dd>
            </div>
            <div>
              <dt>Refundable deposit</dt>
              <dd>{formatPaise(totals.depositPaise)}</dd>
            </div>
            <div>
              <dt>Non-refundable one-time charges</dt>
              <dd>{formatPaise(totals.oneTimePaise)}</dd>
            </div>
            <div>
              <dt>Estimated move-in cost</dt>
              <dd>{formatPaise(totals.moveInPaise)}</dd>
            </div>
          </dl>
          <small>Move-in cost includes the first month, deposit and one-time charges.</small>
        </aside>
      )}
    </section>
  )
}
