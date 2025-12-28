import { FloatingNav } from "@/components/nav/floatingNav";
import { ReturnNavButton } from "@/components/nav/returnNavButton";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { animeSettingsRoute } from "@/routes";
import { TOKENS } from "@/services/ioc";
import { AnimeSettingStore } from "@/services/storeService";
import { useInjection } from "brandi-react";
import { RotateCcw } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { useDebouncedCallback } from "use-debounce";

const AnimeSettingsPage = () => {
  const debounceDelayMs = 500;

  const storeService = useInjection(TOKENS.storeService);
  const { id } = animeSettingsRoute.useParams();
  const animeId = parseInt(id);
  const [animeSetting, setAnimeSetting] = useState<AnimeSettingStore>({
    malId: animeId,
    mappingType: "single",
  });

  const saveSettings = useCallback(async () => {
    await storeService.setAnimeSetting(animeSetting);
  }, [animeSetting, storeService]);

  const saveSettingsDebounced = useDebouncedCallback(
    saveSettings,
    debounceDelayMs,
  );

  const resetSearchString = useCallback(async () => {
    const anime = await storeService.getAnime(animeId);
    if (!anime) {
      return;
    }

    setAnimeSetting({
      ...animeSetting,
      searchString: `${anime.title} @ep`,
    });

    await saveSettingsDebounced();
  }, []);

  useEffect(() => {
    void storeService.getAnimeSetting(animeId).then((x) => {
      if (x) {
        setAnimeSetting(x);
      }
    });
  }, [storeService]);

  return (
    <div>
      <FloatingNav>
        <ReturnNavButton />
      </FloatingNav>
      <div className="grid grid-cols-2 justify-self-center items-center p-5 max-w-3xl gap-5 border-b">
        <div>
          <Label variant="settingHeader">Mapping type</Label>
          <p className="text-sm">
            Specify if we search on Nyaa per episode {"("}single{")"} or per the
            whole batch. In case of batch, a complex mapping between episodes
            must be setup beforehand.
          </p>
        </div>
        <Select
          value={animeSetting?.mappingType}
          onValueChange={async (x) => {
            setAnimeSetting({
              ...animeSetting,
              mappingType:
                x === "single" ? "single" : x === "batch" ? "batch" : "single",
            });
            await saveSettingsDebounced();
          }}
        >
          <SelectTrigger>
            <SelectValue placeholder="Choose mapping" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="single">Single</SelectItem>
            <SelectItem value="batch">Batch</SelectItem>
          </SelectContent>
        </Select>

        <div>
          <Label variant="settingHeader">Search string</Label>
          <p className="text-sm">
            String used for search on Nyaa. Use specific syntax to alter episode
            count formatting.
          </p>
        </div>
        <div className="flex gap-1">
          <Input
            type="text"
            value={animeSetting?.searchString}
            onChange={async (x) => {
              setAnimeSetting({
                ...animeSetting,
                searchString: x.target?.value,
              });
              await saveSettingsDebounced();
            }}
          />
          <Button
            className="cursor-pointer"
            variant="outline"
            onClick={resetSearchString}
          >
            <RotateCcw />
          </Button>
        </div>
      </div>
    </div>
  );
};

export default AnimeSettingsPage;
