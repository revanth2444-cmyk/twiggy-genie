export type Diet = 'veg' | 'nonveg' | 'jain' | 'eggetarian';
export interface Profile { city:string; diet:Diet; allergens:string[]; budget:number }
export interface Address { id:number; label:string; street:string; city:string; lat:number|null; lng:number|null }
export interface Restaurant {
  id:string; name:string; city:string; cuisine:string; description:string;
  lat:number; lng:number; rating:number; open_hours:string; is_open:boolean;
  price_band:number; estimated_eta?:number; distance_km?:number;
}
export interface Dish {
  id:string; restaurant_id:string; name:string; veg_type:'veg'|'egg'|'nonveg';
  jain_friendly:boolean; spice_level:number; allergens:string[]; price:number;
  prep_minutes:number; rating:number;
}
export interface CartItem extends Dish { quantity:number }
export interface Recommendation extends Dish { restaurant:Restaurant }
export interface Cart {
  items:CartItem[]; restaurant:Restaurant|null; subtotal:number; delivery:number;
  tax:number; total:number; eta:number; deliveryAddress?:Address|null; distanceKm?:number;
}
export interface Preview extends Cart { confirmationId:string; additionalConfirmation:boolean }
export interface Order extends Cart { id:number; created:number; status:string }
export interface WorkspaceData {
  cart:Cart; profile:Profile; orders:Order[]; addresses:Address[]; activeAddress:Address|null; assistantMode:string;
  memory:{orderCount:number;preferredSpice:number|null;restaurants:{restaurant:Restaurant;count:number}[];dishes:{dish:Dish;restaurant:Restaurant;count:number}[]};
}
export interface ToolEvent { name:string; status:string }
export type AgentState = Record<string,unknown>;
export interface ChatResult {
  message:string; state:AgentState; trace:ToolEvent[]; choices?:Recommendation[];
  alternatives?:Recommendation[]; preview?:Preview; order?:Order; menu?:Dish[]; menuRestaurantId?:string;
}
export interface ChatMessage {
  role:'user'|'genie'; text?:string; message?:string; trace?:ToolEvent[];
  choices?:Recommendation[]; alternatives?:Recommendation[]; order?:Order; menu?:Dish[]; menuRestaurantId?:string;
}
export type StreamEvent =
  | {type:'delta';text:string}
  | {type:'tool';name:string;status:string}
  | {type:'done';result:ChatResult}
  | {type:'error';message:string};
export function errorMessage(e:unknown):string { return e instanceof Error ? e.message : 'Request failed'; }
