export type ExcelRow = { [key: string]: string | number | Date };

export enum Period {
  DAY = 'Day',
  WEEK = 'Week',
  MONTH = 'Month',
}

export type ChartDataPoint = {
  date: string;
  [key: string]: number | string;
};
