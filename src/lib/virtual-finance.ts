import type { AssetItem, VirtualFinanceSettings } from "@/lib/workspace";

export type VirtualTransaction = {
  id: string;
  kind: "income" | "expense";
  category: string;
  amount: number;
  date: string;
  note: string;
  virtual: boolean;
  savingsAccount?: 0 | 1;
  order: number;
  outsideSimulation?: boolean;
  balanceAfter: number;
};

export type VirtualFinanceSummary = {
  transactions: VirtualTransaction[];
  checkingBalance: number;
  savingsBalances: [number, number];
  totalBalance: number;
  monthlyIncome: number;
  monthlyExpense: number;
  monthlySavings: number;
};

export function calculateVirtualFinance(
  settings: VirtualFinanceSettings,
  manualItems: AssetItem[],
  today: string,
): VirtualFinanceSummary {
  const currentMonth = today.slice(0, 7);
  const transactionInputs: Omit<VirtualTransaction, "balanceAfter">[] = [];

  for (let month = settings.startMonth; month <= currentMonth; ) {
    const payday = `${month}-${String(settings.payday).padStart(2, "0")}`;
    if (payday <= today) {
      transactionInputs.push({
        id: `virtual-salary-${month}`,
        kind: "income",
        category: "군 월급",
        amount: settings.monthlySalary,
        date: payday,
        note: "가상 급여",
        virtual: true,
        order: 0,
      });

      settings.savingsAmounts.forEach((amount, index) => {
        if (amount > 0) {
          transactionInputs.push({
            id: `virtual-savings-${index}-${month}`,
            kind: "expense",
            category: `적금 통장 ${index + 1}`,
            amount,
            date: payday,
            note: "가상 적금 납입",
            virtual: true,
            savingsAccount: index as 0 | 1,
            order: index + 1,
          });
        }
      });
    }

    const [yearText, monthText] = month.split("-");
    const next = new Date(Number(yearText), Number(monthText), 1);
    month = `${next.getFullYear()}-${String(next.getMonth() + 1).padStart(2, "0")}`;
  }

  for (const item of manualItems) {
    transactionInputs.push({
      id: item.id,
      kind: item.kind,
      category: item.category,
      amount: item.amount,
      date: item.date,
      note: item.note,
      virtual: false,
      order: 3,
      outsideSimulation: item.date > today || item.date < `${settings.startMonth}-01`,
    });
  }

  transactionInputs.sort(
    (left, right) =>
      left.date.localeCompare(right.date) ||
      left.order - right.order ||
      left.id.localeCompare(right.id),
  );

  let checkingBalance = settings.openingBalance;
  const savingsBalances: [number, number] = [0, 0];
  let monthlyIncome = 0;
  let monthlyExpense = 0;
  let monthlySavings = 0;
  const transactions = transactionInputs.map((transaction) => {
    if (!transaction.outsideSimulation) {
      if (transaction.kind === "income") {
        checkingBalance += transaction.amount;
      } else {
        checkingBalance -= transaction.amount;
        if (transaction.savingsAccount !== undefined) {
          savingsBalances[transaction.savingsAccount] += transaction.amount;
        }
      }
    }

    if (!transaction.outsideSimulation && transaction.date.startsWith(currentMonth)) {
      if (transaction.kind === "income") monthlyIncome += transaction.amount;
      else if (transaction.savingsAccount === undefined) monthlyExpense += transaction.amount;
      else monthlySavings += transaction.amount;
    }

    return { ...transaction, balanceAfter: checkingBalance };
  });

  transactions.sort((left, right) => right.date.localeCompare(left.date) || right.order - left.order);

  return {
    transactions,
    checkingBalance,
    savingsBalances,
    totalBalance: checkingBalance + savingsBalances[0] + savingsBalances[1],
    monthlyIncome,
    monthlyExpense,
    monthlySavings,
  };
}
